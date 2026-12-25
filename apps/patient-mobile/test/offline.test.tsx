import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { store } from '@/offline/store';
import { longDay } from '@/ui/dates';
import {
  base,
  KEY,
  openApp,
  patient,
  prescribed,
  type Reply,
  serve,
  serverDay,
  serveSession,
} from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const openTab = async (name: string) => fireEvent.press((await screen.findAllByText(name)).at(-1)!);
const outbox = async (patientId = patient.patientId) =>
  JSON.parse((await store.read(`outbox:${patientId}`)) ?? '[]') as { kind: string; id: string }[];
/** Lets everything that does not wait for a timer finish. */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(100)));
const refusal = (code: string): Reply => ({ status: 409, body: { error: { code } } });
/** Everything the server knows is out of reach, as it is without a connection. */
const noServer = () => {
  globalThis.fetch = jest.fn(async () => Promise.reject(new TypeError('Network request failed')));
};
const recordSession = async () => {
  await press('Open session');
  await press('Start session');
  await press('Done');
  await screen.findByText('Exercise 2 of 2');
  await press('Skip');
  await press('Finish session');
};

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:4000';
  await SecureStore.setItemAsync(KEY, 'token-1');
});

it('records a whole session without a connection, and sends it once, in order, later', async () => {
  const { calls, setConnection } = serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  setConnection('offline');
  await recordSession();
  expect(await screen.findByText('Saved on this phone')).toBeTruthy();
  expect(screen.getByText(/has not reached your clinician yet/)).toBeTruthy();
  expect(screen.queryByText('Session saved')).toBeNull();

  await press('Back to Home');
  expect(await screen.findByText(/4 changes are saved on this phone/)).toBeTruthy();
  expect(screen.getByText('Partly completed')).toBeTruthy();
  const waiting = await outbox();
  calls.length = 0;
  setConnection('online');
  await press('Try again');
  await waitFor(() => expect(screen.queryByText(/saved on this phone/)).toBeNull());
  const sent = calls.filter(({ path }) => path.startsWith(`${base}/sessions`));
  expect(sent.map(({ path }) => path.split('/').at(-1))).toEqual([
    'sessions',
    'records',
    'records',
    'submit',
  ]);
  // Told in the patient's own times, not the time of sending.
  expect(sent.slice(0, 3).map(({ body }) => body.id)).toEqual(waiting.slice(0, 3).map(({ id }) => id));
  expect(await outbox()).toEqual([]);
  expect(screen.getByText('Partly completed')).toBeTruthy();
});

it('sends the same change again when the reply was lost', async () => {
  const { calls, setConnection } = serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  setConnection('replyLost');
  await press('Open session');
  await press('Start session');
  await screen.findByText('Exercise 1 of 2');
  await waitFor(() => expect(screen.getByText(/1 change is saved on this phone/)).toBeTruthy());
  setConnection('online');
  await act(async () => void jest.advanceTimersByTime(30_000));
  await settle();
  expect(await outbox()).toEqual([]);
  const starts = calls.filter(({ path }) => path.endsWith('/sessions'));
  expect(starts).toHaveLength(2);
  expect(starts[1]).toEqual(starts[0]);
});

it('opens without a connection, with the plan and the answers the phone kept', async () => {
  const { setConnection } = serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  setConnection('offline');
  await press('Open session');
  await press('Start session');
  await press('Done');
  await screen.findByText('Exercise 2 of 2');
  await screen.unmount();

  noServer();
  await openApp();
  expect(await screen.findByText(/This is what your phone saved on/)).toBeTruthy();
  await press('Continue session');
  expect(await screen.findByText('Exercise 2 of 2')).toBeTruthy();
  expect((await outbox()).map(({ kind }) => kind)).toEqual(['start', 'record']);
});

it('keeps the server’s record in a conflict, says so, and still sends a discomfort report', async () => {
  const { calls, replies, setConnection } = serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  setConnection('offline');
  await press('Open session');
  await press('Start session');
  await press('Done');
  await press('I feel discomfort');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Placeholder option' }));
  await press('Send to my clinician');
  await screen.findByText('Not sent yet');

  setConnection('online');
  // Another phone started it in the meantime.
  replies[`${base}/sessions`] = refusal('SESSION_ALREADY_STARTED');
  await press('Send now');
  expect(await screen.findByText('Sent to your clinician')).toBeTruthy();
  const report = calls.filter(({ path }) => path.endsWith('/discomfort-reports')).at(-1);
  expect(report?.body.sessionId).toBeNull();
  expect(calls.some(({ path }) => path.endsWith('/records'))).toBe(false);

  await press('Back');
  await press('Back to Home');
  expect(
    await screen.findByText(new RegExp(`not added: Test session on ${longDay(serverDay)}`)),
  ).toBeTruthy();
  await press('I have read this');
  await waitFor(() => expect(screen.queryByText(/not added/)).toBeNull());
  expect(await outbox()).toEqual([]);
});

it('says plainly when a discomfort report was refused', async () => {
  const { replies } = serveSession();
  replies[`${base}/discomfort-reports`] = refusal('OPTIONS_CHANGED');
  await openApp();
  await press('I feel discomfort');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Placeholder option' }));
  await press('Send to my clinician');
  expect(await screen.findByText('This was not sent')).toBeTruthy();
  expect(screen.getByText(/did not get this discomfort report: Placeholder option/)).toBeTruthy();
});

it('forgets the plan when signing out, but sends the rest at the next sign-in', async () => {
  const { replies, setConnection } = serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  setConnection('offline');
  await press('Open session');
  await press('Start session');
  await press('Pause and finish later');
  await openTab('Profile');
  expect(await screen.findByText(/this stays on the phone and is sent when you sign in here/)).toBeTruthy();
  expect(await store.read(`cache:${patient.patientId}:day:${serverDay}`)).not.toBeNull();
  await press('Sign out');
  await screen.findByRole('button', { name: 'Sign in' });
  await settle();
  expect(await store.read(`cache:${patient.patientId}:day:${serverDay}`)).toBeNull();
  expect(await outbox()).toHaveLength(1);

  setConnection('online');
  replies['/auth/sign-in/email'] = { status: 200, token: 'token-2' };
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@step-ai.example');
  await fireEvent.changeText(screen.getByLabelText(/^Password/), 'synthetic-password');
  await press('Sign in');
  await press('Continue session');
  expect(await screen.findByText('Exercise 1 of 2')).toBeTruthy();
  await settle();
  expect(await outbox()).toEqual([]);
});

it('never sends what another patient recorded on this phone', async () => {
  const other = [{ kind: 'start', id: 'x', about: 'x', sessionId: 'x', body: { id: 'x' } }];
  await store.write('outbox:someone-else', JSON.stringify(other));
  const { calls } = serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  expect(calls.some(({ body }) => body.id === 'x')).toBe(false);
  expect(await outbox('someone-else')).toEqual(other);
});

it('does not move on when the phone cannot store the answer', async () => {
  const { calls } = serveSession();
  await openApp();
  await press('Open session');
  const write = jest.spyOn(store, 'write').mockRejectedValue(new Error('disk full'));
  await press('Start session');
  expect(await screen.findByText(/could not be saved on this phone/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Start session' })).toBeTruthy();
  expect(calls.some(({ path }) => path.endsWith('/sessions'))).toBe(false);
  write.mockRestore();
});

it('signs out when the server says so, even with a copy on the phone', async () => {
  serveSession();
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  await screen.unmount();
  serve({ '/me': { status: 401 }, '/auth/sign-out': { status: 200 } });
  await openApp();
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
});

it('sends what is waiting when the app comes back into view', async () => {
  const listeners: ((state: 'active') => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener);
    return { remove: () => undefined };
  });
  const { setConnection } = serveSession(prescribed);
  await openApp();
  await screen.findByRole('button', { name: 'Open session' });
  setConnection('offline');
  await press('Open session');
  await press('Start session');
  await screen.findByText(/1 change is saved on this phone/);
  setConnection('online');
  await act(async () => listeners.forEach((listener) => listener('active')));
  await settle();
  expect(await outbox()).toEqual([]);
  jest.restoreAllMocks();
});
