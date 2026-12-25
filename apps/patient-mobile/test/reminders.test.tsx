import type { Today } from '@step-ai/contracts';
import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { DEFAULT_SETTINGS, MAX_REMINDERS, moveTime, planReminders } from '@/reminders/plan';
import { addDays } from '@/ui/dates';
import { base, KEY, openApp, prescribed, serve, serverDay, signedInReplies } from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));

const all = { ...DEFAULT_SETTINGS, sessions: true, snacks: true };
const slot = (kind: 'session' | 'snack', occurrence = 1, submittedAt: string | null = null) => ({
  prescribed: { ...prescribed, id: kind, kind },
  occurrence,
  performed: submittedAt ? { submittedAt } : null,
});
const day = (date: string, sessions: object[]) => ({ date, program: null, sessions }) as unknown as Today;
const threeSnacks = [slot('snack', 1), slot('snack', 2), slot('snack', 3)];
const local = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
const planned = (days: Today[], settings = all, now = new Date(2026, 0, 5, 0, 0)) =>
  planReminders(days, settings, now).map(({ kind, at }) => `${kind} ${local(at)}`);

describe('the plan', () => {
  it('reminds once for sessions and spreads snacks over the allowed hours', () => {
    const days = [day('2026-01-05', [slot('session'), slot('session'), ...threeSnacks])];
    expect(planned(days)).toEqual([
      'session 2026-1-5 9:00',
      'snack 2026-1-5 10:00',
      'snack 2026-1-5 14:00',
      'snack 2026-1-5 18:00',
    ]);
  });

  it('respects each choice, and is empty until the patient asks', () => {
    const days = [day('2026-01-05', [slot('session'), slot('snack')])];
    expect(planned(days, DEFAULT_SETTINGS)).toEqual([]);
    expect(planned(days, { ...all, snacks: false })).toEqual(['session 2026-1-5 9:00']);
    expect(planned(days, { ...all, sessions: false })).toEqual(['snack 2026-1-5 14:00']);
  });

  it('skips what was recorded and what is already past', () => {
    const done = '2026-01-05T03:00:00Z';
    const days = [
      day('2026-01-05', [
        slot('session', 1, done),
        slot('snack', 1, done),
        slot('snack', 2),
        slot('snack', 3),
      ]),
    ];
    expect(planned(days)).toEqual(['snack 2026-1-5 14:00', 'snack 2026-1-5 18:00']);
    expect(planned(days, all, new Date(2026, 0, 5, 15, 0))).toEqual(['snack 2026-1-5 18:00']);
  });

  it('never goes over what an iPhone keeps, and drops the latest first', () => {
    const many = Array.from({ length: 12 }, (_, index) => slot('snack', index + 1));
    const days = Array.from({ length: 14 }, (_, index) => day(addDays('2026-01-05', index), many));
    const reminders = planReminders(days, all, new Date(2026, 0, 5));
    expect(reminders).toHaveLength(MAX_REMINDERS);
    expect(local(reminders[0]!.at)).toBe('2026-1-5 8:30');
  });

  it('keeps every reminder inside the allowed hours, whatever is moved', () => {
    expect(moveTime(all, 'from', 100)).toMatchObject({
      from: 19.5 * 60,
      sessionTime: 19.5 * 60,
      to: 20 * 60,
    });
    expect(moveTime(all, 'to', -100)).toMatchObject({ from: 8 * 60, sessionTime: 8.5 * 60, to: 8.5 * 60 });
    expect(moveTime(all, 'sessionTime', 100).sessionTime).toBe(20 * 60);
    expect(moveTime(all, 'to', 100).to).toBe(23.5 * 60);
  });
});

describe('the settings', () => {
  const scheduled = jest.mocked(Notifications.scheduleNotificationAsync);
  const cancelled = jest.mocked(Notifications.cancelAllScheduledNotificationsAsync);
  const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
  const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(100)));
  const tomorrow = addDays(serverDay, 1);

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:4000';
    await SecureStore.setItemAsync(KEY, 'token-1');
    const plan = day(tomorrow, [slot('session')]);
    serve({
      ...signedInReplies,
      '/auth/sign-out': { status: 200 },
      [`${base}/today`]: { status: 200, body: day(serverDay, []) },
      [`${base}/upcoming`]: { status: 200, body: { days: [plan] } },
    });
    await openApp();
    await fireEvent.press((await screen.findAllByText('Profile')).at(-1)!);
    await press('Reminders');
    await screen.findByText(/never say anything about your health/);
  });

  it('asks the phone only when the patient turns reminders on, then follows their time', async () => {
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(scheduled).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Remind me about sessions' }));
    await settle();
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(scheduled).toHaveBeenCalledTimes(1);
    expect(scheduled.mock.calls[0]?.[0].content).toEqual({
      title: 'Step AI',
      body: 'Open the app to see what is planned today.',
    });

    await press('Session reminder: later');
    await settle();
    expect(screen.getByText('9:30 am')).toBeTruthy();
    const { date } = scheduled.mock.lastCall?.[0].trigger as { date: Date };
    expect([date.getHours(), date.getMinutes()]).toEqual([9, 30]);

    scheduled.mockClear();
    cancelled.mockClear();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Remind me about sessions' }));
    await settle();
    expect(cancelled).toHaveBeenCalled();
    expect(scheduled).not.toHaveBeenCalled();
  });

  it('explains when the phone does not allow reminders', async () => {
    jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({
      granted: false,
    } as Notifications.NotificationPermissionsStatus);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Remind me about sessions' }));
    await settle();
    expect(screen.getByText(/does not allow reminders/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open phone settings' })).toBeTruthy();
    expect(scheduled).not.toHaveBeenCalled();
  });

  it('removes every reminder when the patient signs out', async () => {
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Remind me about sessions' }));
    await settle();
    await press('Back');
    cancelled.mockClear();
    await press('Sign out');
    await screen.findByRole('button', { name: 'Sign in' });
    await settle();
    expect(cancelled).toHaveBeenCalled();
  });
});
