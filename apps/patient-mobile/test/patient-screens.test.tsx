import { fireEvent, screen } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { base, KEY, onboarding, openApp, type Reply, serve, signedInReplies } from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());
jest.mock('expo-linking', () => ({
  ...jest.requireActual<typeof Linking>('expo-linking'),
  openURL: jest.fn(async () => true),
}));
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));

const exercise = {
  id: 'e1',
  exerciseId: 'e1',
  exerciseVersionId: 'e1',
  name: 'Placeholder one',
  instructions: 'Placeholder instructions',
  precautions: null,
  media: {
    id: 'm1',
    kind: 'image',
    url: 'http://localhost:7070/m1',
    description: 'Placeholder picture of a chair',
  },
  isPlaceholder: true,
  sets: null,
  repetitions: 1,
  durationSeconds: null,
  restSeconds: null,
  intensity: null,
};
const planned = {
  id: 'p1',
  name: 'Test session',
  kind: 'session',
  timesPerDay: 1,
  weekdays: [1, 3],
  fromWeek: 1,
  toWeek: 4,
  exercises: [exercise],
};
const snack = { ...planned, id: 'p2', name: 'Test snack', kind: 'snack', timesPerDay: 2 };
const performedSnack = {
  id: 's1',
  prescribedSessionId: 'p2',
  name: 'Test snack',
  kind: 'snack',
  occurrence: 1,
  programVersionNumber: 2,
  scheduledOn: '2026-01-05',
  status: 'completed',
  startedAt: '2026-01-05T05:00:00Z',
  submittedAt: '2026-01-05T05:05:00Z',
  difficulty: null,
  comment: null,
  exercises: [],
};
const today = {
  date: '2026-01-05',
  program: {
    name: 'Test program',
    week: 2,
    weeks: 12,
    versionNumber: 2,
    publishedAt: '2026-01-03T05:00:00Z',
  },
  sessions: [
    { prescribed: planned, occurrence: 1, performed: null },
    { prescribed: snack, occurrence: 1, performed: performedSnack },
    { prescribed: snack, occurrence: 2, performed: null },
  ],
};
const week = (dates: string[]) => ({
  today: '2026-01-07',
  days: dates.map((date, index) => ({
    date,
    items:
      index === 0
        ? [
            {
              name: 'Test session',
              kind: 'session',
              occurrence: 1,
              prescribedSessionId: 'p1',
              status: 'partially_completed',
              performed: { ...performedSnack, prescribedSessionId: 'p1' },
            },
            {
              name: 'Test snack',
              kind: 'snack',
              occurrence: 1,
              prescribedSessionId: 'p2',
              status: 'completed',
              performed: performedSnack,
            },
          ]
        : index === 1
          ? [
              {
                name: 'Test session',
                kind: 'session',
                occurrence: 1,
                prescribedSessionId: 'p1',
                status: 'missed',
                performed: null,
              },
            ]
          : [],
  })),
});
const thisWeek = week([5, 6, 7, 8, 9, 10, 11].map((day) => `2026-01-${String(day).padStart(2, '0')}`));

const ok = (body: object): Reply => ({ status: 200, body });
const replies = {
  ...signedInReplies,
  [`${base}/today`]: ok(today),
  [`${base}/progress`]: ok(thisWeek),
  [`${base}/program`]: ok({
    program: {
      versionId: 'v2',
      versionNumber: 2,
      name: 'Test program',
      startsOn: '2025-12-29',
      weeks: 12,
      currentWeek: 2,
      publishedBy: 'Test Clinician A',
      publishedAt: '2026-01-03T05:00:00Z',
      sessions: [planned, snack],
    },
  }),
};
const press = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('button', { name }));
const openTab = async (name: string) => fireEvent.press((await screen.findAllByText(name)).at(-1)!);

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:4000';
  await SecureStore.setItemAsync(KEY, 'token-1');
});

describe('the first sign-in', () => {
  it('shows no exercises until the patient accepts the privacy notice', async () => {
    const calls = serve({
      ...replies,
      [`${base}/onboarding`]: ok({ ...onboarding, privacyAccepted: false }),
      [`${base}/onboarding/privacy`]: ok(onboarding),
    });
    await openApp();
    expect(await screen.findByText('Placeholder privacy notice')).toBeTruthy();
    await press('Continue');
    expect(calls.some(({ path }) => path.endsWith('/privacy') || path.endsWith('/today'))).toBe(false);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'I have read this and I agree' }));
    await press('Continue');
    expect(await screen.findByText('Hello, Test Patient A')).toBeTruthy();
    expect(calls.find(({ path }) => path.endsWith('/privacy'))?.body.version).toBe('v1');
  });
});

it('shows the day on Home, with one snack at a time', async () => {
  serve(replies);
  await openApp();
  expect(await screen.findByText('Test program. Week 2 of 12')).toBeTruthy();
  expect(screen.getByText(/Your clinician updated your program on 3 January/)).toBeTruthy();
  expect(screen.getByText('1 of 2 recorded today')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Open exercise snack' })).toHaveLength(1);
  // Repetitions alone say nothing about time, so no duration is shown.
  expect(screen.queryByText(/minute/)).toBeNull();

  await press('Open exercise snack');
  expect(await screen.findByRole('button', { name: 'Start session' })).toBeTruthy();
});

it('shows the program and each exercise, with words for the picture', async () => {
  serve(replies);
  await openApp();
  await openTab('My Program');
  expect(await screen.findByText('Updated by Test Clinician A, 3 January')).toBeTruthy();
  expect(screen.getAllByText('Monday, Wednesday')).toHaveLength(2);
  expect(screen.getAllByText('Weeks 1 to 4')).toHaveLength(2);
  expect(screen.getByText('Exercise snack, 2 times a day')).toBeTruthy();

  await fireEvent.press(screen.getAllByRole('button', { name: 'Exercise 1: Placeholder one' })[0]!);
  expect(await screen.findByLabelText('Placeholder picture of a chair')).toBeTruthy();
  expect(screen.queryByText('Precautions')).toBeNull();
});

it('shows progress by week without calling anything missed', async () => {
  serve(replies);
  await openApp();
  await openTab('Progress');
  expect(await screen.findByText('Test session: Partly completed')).toBeTruthy();
  expect(screen.getByText('Test session: Not recorded')).toBeTruthy();
  expect(screen.getByText('Test snack (snack): Completed')).toBeTruthy();
  expect(screen.queryByText(/missed/i)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Later week' })).toBeNull();
});

it('lets the patient record an earlier day late, and says which day it is', async () => {
  const calls = serve({
    ...replies,
    [`${base}/days/2026-01-06`]: ok({ ...today, date: '2026-01-06' }),
    [`${base}/sessions`]: 'offline',
  });
  await openApp();
  await openTab('Progress');
  await screen.findByText('Test session: Not recorded');
  // Sessions with a final answer are not offered again.
  expect(screen.getAllByText('Record it now')).toHaveLength(1);
  await press('Record Test session for Tuesday 6 January');
  expect(await screen.findByText(/This was planned for Tuesday 6 January/)).toBeTruthy();
  await press('Start session');
  expect(await screen.findByText('Exercise 1 of 1')).toBeTruthy();
  expect(calls.find(({ path }) => path.endsWith('/sessions'))?.body.scheduledOn).toBe('2026-01-06');
});

describe('reporting discomfort', () => {
  it('shows the clinic’s wording and sends the report again unchanged after a failure', async () => {
    let offline = true;
    const calls = serve({
      ...replies,
      [`${base}/discomfort-reports`]: () => (offline ? 'offline' : ok({})),
    });
    await openApp();
    await press('I feel discomfort');
    expect(await screen.findByText('Placeholder safety message')).toBeTruthy();
    expect(screen.getByText(/has not been reviewed yet/)).toBeTruthy();
    await press('Call 000');
    expect(Linking.openURL).toHaveBeenCalledWith('tel:000');
    expect(screen.getByText(/Nobody is alerted right away/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Placeholder option' }));
    await press('Send to my clinician');
    expect(await screen.findByText('Not sent yet')).toBeTruthy();
    expect(screen.getByText(/your clinician cannot see it yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Call 000' })).toBeTruthy();

    offline = false;
    await press('Send now');
    expect(await screen.findByText('Sent to your clinician')).toBeTruthy();
    const sent = calls.filter(({ path }) => path.endsWith('/discomfort-reports'));
    expect(sent).toHaveLength(2);
    expect(sent[0]?.body).toMatchObject({ optionIds: ['o1'], sessionId: null });
    expect(sent[1]?.body.id).toBe(sent[0]?.body.id);
  });
});
