import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { base, exercise, KEY, openApp, prescribed, serve, serveSession, signedInReplies } from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
}));

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:4000';
  await SecureStore.setItemAsync(KEY, 'token-1');
});

it('records each exercise and finishes only when the patient says so', async () => {
  const { calls } = serveSession();
  const count = (end: string) => calls.filter(({ path }) => path.endsWith(end)).length;
  await openApp();
  await press('Open session');
  await screen.findByRole('button', { name: 'Start session' });
  expect(count('/sessions')).toBe(0);

  await press('Start session');
  expect(await screen.findByText('Exercise 1 of 2')).toBeTruthy();
  expect(screen.getByText('1 repetition')).toBeTruthy();
  expect(screen.getByText('Placeholder precautions')).toBeTruthy();
  expect(screen.queryByText(/set/)).toBeNull();
  await press('Done');
  expect(await screen.findByText('Exercise 2 of 2')).toBeTruthy();
  await press('Skip');

  expect(await screen.findByText('Check your answers')).toBeTruthy();
  await press('Change Placeholder two');
  await press('Did part of it');
  expect(await screen.findByText('Check your answers')).toBeTruthy();
  expect(count('/submit')).toBe(0);

  await fireEvent.press(screen.getByRole('radio', { name: 'Hard' }));
  await fireEvent.changeText(screen.getByLabelText(/Anything to tell your clinician/), ' Tired ');
  await press('Finish session');
  expect(await screen.findByText('Session saved')).toBeTruthy();
  expect(screen.getByText('1 of 2 exercises done')).toBeTruthy();
  expect(count('/submit')).toBe(1);
  expect(calls.find(({ path }) => path.endsWith('/submit'))?.body).toMatchObject({
    difficulty: 'hard',
    comment: 'Tired',
  });
  await press('Back to Home');
  expect(await screen.findByText('Partly completed')).toBeTruthy();
});

it('continues where the patient left off', async () => {
  serveSession();
  await openApp();
  await press('Open session');
  await press('Start session');
  await press('Done');
  await screen.findByText('Exercise 2 of 2');
  await press('Pause and finish later');
  await press('Continue session');
  expect(await screen.findByText('Exercise 2 of 2')).toBeTruthy();
});

it('records what is left as skipped only after the patient confirms that they stop', async () => {
  const { calls } = serveSession();
  const records = () => calls.filter(({ path }) => path.endsWith('/records')).map(({ body }) => body.result);
  await openApp();
  await press('Open session');
  await press('Start session');
  await press('Done');
  await screen.findByText('Exercise 2 of 2');
  await press('Stop here');
  expect(records()).toEqual(['done']);
  await press('Stop and check answers');
  expect(await screen.findByText('Check your answers')).toBeTruthy();
  expect(records()).toEqual(['done', 'skipped']);
});

it('has a timer that pauses, resumes, and never records anything', async () => {
  const timed = {
    ...prescribed,
    exercises: [exercise('e1', 'Placeholder one', { repetitions: null, durationSeconds: 30 })],
  };
  const { calls } = serveSession(timed);
  await openApp();
  expect(await screen.findByText('About 1 minute')).toBeTruthy();
  await press('Open session');
  await press('Start session');
  await press('Start timer: Exercise timer');
  const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
  await wait(10_000);
  expect(screen.getByText('0:20')).toBeTruthy();
  await press('Pause timer: Exercise timer');
  await wait(10_000);
  expect(screen.getByText('0:20')).toBeTruthy();
  await press('Resume timer: Exercise timer');
  await wait(25_000);
  expect(screen.getByText('0:00')).toBeTruthy();
  expect(screen.getByText(/Nothing is recorded until you choose/)).toBeTruthy();
  expect(calls.filter(({ path }) => path.endsWith('/records'))).toHaveLength(0);
});

describe('creating an account', () => {
  async function fillIn(password = 'synthetic-password') {
    await press('I have an invitation code');
    await fireEvent.changeText(await screen.findByLabelText('Invitation code'), 'ABCDE-FGHJK');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'new@step-ai.example');
    await fireEvent.changeText(screen.getByLabelText(/^Password/), password);
    await press('Create account');
  }
  beforeEach(() => SecureStore.deleteItemAsync(KEY));

  it('signs the patient in', async () => {
    serve({
      '/invitations/activate': { status: 200, body: { activated: true } },
      '/auth/sign-in/email': { status: 200, token: 'token-2' },
      ...signedInReplies,
      [`${base}/today`]: { status: 200, body: { date: '2026-01-05', program: null, sessions: [] } },
    });
    await openApp();
    await fillIn();
    expect(await screen.findByText('No program yet')).toBeTruthy();
  });

  it('explains a code that does not work', async () => {
    serve({
      '/invitations/activate': { status: 409, body: { error: { code: 'INVITATION_INVALID' } } },
    });
    await openApp();
    await fillIn();
    expect(await screen.findByText(/This code does not work/)).toBeTruthy();
  });

  it('does not send a password that is too short', async () => {
    const calls = serve({});
    await openApp();
    await fillIn('short');
    await waitFor(() => expect(screen.getByText(/Choose a password with at least 12/)).toBeTruthy());
    expect(calls).toHaveLength(0);
  });
});

describe('passwords', () => {
  it('are replaced with a code from the clinic', async () => {
    await SecureStore.deleteItemAsync(KEY);
    let isValid = false;
    const calls = serve({
      '/password-resets/use': () =>
        isValid
          ? { status: 200, body: { done: true } }
          : { status: 409, body: { error: { code: 'CODE_INVALID' } } },
    });
    await openApp();
    await press('I forgot my password');
    await fireEvent.changeText(await screen.findByLabelText('Reset code'), 'ABCDE-FGHJK');
    await fireEvent.changeText(screen.getByLabelText(/^New password/), 'short');
    await press('Save new password');
    expect(await screen.findByText(/Choose a password with at least 12/)).toBeTruthy();
    expect(calls).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText(/^New password/), 'another-long-password');
    await press('Save new password');
    expect(await screen.findByText(/This code does not work/)).toBeTruthy();
    isValid = true;
    await press('Save new password');
    expect(await screen.findByText(/Your new password is saved/)).toBeTruthy();
    await press('Back to sign in');
    expect(await screen.findByLabelText('Email')).toBeTruthy();
  });

  it('are changed without signing this phone out', async () => {
    let reply: Support.Reply = { status: 400, body: { code: 'INVALID_PASSWORD' } };
    const { replies, calls } = serveSession();
    replies['/auth/change-password'] = () => reply;
    await openApp();
    await fireEvent.press(await screen.findByText('Profile'));
    await press('Change password');
    await fireEvent.changeText(await screen.findByLabelText('Current password'), 'synthetic-password');
    await fireEvent.changeText(screen.getByLabelText(/^New password/), 'another-long-password');
    await press('Change password');
    expect(await screen.findByText('That current password is not right.')).toBeTruthy();
    expect(await SecureStore.getItemAsync(KEY)).toBe('token-1');

    reply = { status: 200, token: 'token-2' };
    await press('Change password');
    expect(await screen.findByText('Your password is changed.')).toBeTruthy();
    expect(await SecureStore.getItemAsync(KEY)).toBe('token-2');
    expect(calls.at(-1)?.body).toMatchObject({ revokeOtherSessions: true });
    await press('Back to Profile');
    expect(await screen.findByText('Name: Test Patient A')).toBeTruthy();
  });
});
