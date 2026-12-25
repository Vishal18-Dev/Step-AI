import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { KEY, openApp, patient, type Reply, serve } from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());
jest.mock('expo-crypto', () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
}));

const base = `/patients/${patient.patientId}`;
const exercise = (id: string, name: string) => ({
  id,
  exerciseId: id,
  exerciseVersionId: id,
  name,
  instructions: 'Placeholder instructions',
  precautions: 'Placeholder precautions',
  isPlaceholder: true,
  sets: null,
  repetitions: 1,
  durationSeconds: null,
  restSeconds: null,
  intensity: null,
});
const prescribed = {
  id: 'planned-1',
  name: 'Test session',
  weekdays: [1],
  fromWeek: 1,
  toWeek: 1,
  exercises: [exercise('e1', 'Placeholder one'), exercise('e2', 'Placeholder two')],
};

/** A small stand-in for the API that remembers one session, like the real one does. */
function serveSession() {
  const results: Record<string, string> = {};
  let sessionId: string | null = null;
  let submittedAt: string | null = null;
  let offline = false;
  const performed = () => ({
    id: sessionId,
    prescribedSessionId: prescribed.id,
    name: prescribed.name,
    programVersionNumber: 1,
    scheduledOn: '2026-01-05',
    status: submittedAt ? 'partially_completed' : 'in_progress',
    startedAt: '2026-01-05T05:00:00Z',
    submittedAt,
    exercises: prescribed.exercises.map(({ id, name }) => ({
      prescribedExerciseId: id,
      name,
      result: results[id] ?? null,
    })),
  });
  const saved =
    (save: (body: Record<string, string>) => void) =>
    (body: Record<string, string>): Reply => {
      if (offline) return 'offline';
      save(body);
      return { status: 200, body: performed() };
    };
  // The session id is chosen by the app, so its paths are only known once it starts.
  const replies: Parameters<typeof serve>[0] = {
    '/me': { status: 200, body: patient },
    [`${base}/today`]: () => ({
      status: 200,
      body: {
        date: '2026-01-05',
        program: { name: 'Test program', week: 1, weeks: 1 },
        sessions: [{ prescribed, performed: sessionId ? performed() : null }],
      },
    }),
    [`${base}/sessions`]: saved((body) => {
      sessionId = body.id ?? null;
      replies[`${base}/sessions/${sessionId}/records`] = saved((record) => {
        results[record.prescribedExerciseId ?? ''] = record.result ?? '';
      });
      replies[`${base}/sessions/${sessionId}/submit`] = saved((submit) => {
        submittedAt = submit.submittedAt ?? null;
      });
    }),
  };
  return { calls: serve(replies), setOffline: (value: boolean) => void (offline = value) };
}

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

  await press('Finish session');
  expect(await screen.findByText('Session saved')).toBeTruthy();
  expect(count('/submit')).toBe(1);
  await press('Back to Home');
  expect(await screen.findByText('Partly completed')).toBeTruthy();
});

it('says when an answer was not saved, and sends the same one again', async () => {
  const { calls, setOffline } = serveSession();
  await openApp();
  await press('Open session');
  await press('Start session');
  await screen.findByText('Exercise 1 of 2');

  setOffline(true);
  await press('Done');
  expect(await screen.findByText(/That was not saved/)).toBeTruthy();
  expect(screen.getByText('Exercise 1 of 2')).toBeTruthy();

  setOffline(false);
  await press('Done');
  expect(await screen.findByText('Exercise 2 of 2')).toBeTruthy();
  const records = calls.filter(({ path }) => path.endsWith('/records'));
  expect(records).toHaveLength(2);
  expect(records[1]).toEqual(records[0]);
});

it('continues where the patient left off', async () => {
  serveSession();
  await openApp();
  await press('Open session');
  await press('Start session');
  await press('Done');
  await screen.findByText('Exercise 2 of 2');
  await press('Finish later');
  await press('Continue session');
  expect(await screen.findByText('Exercise 2 of 2')).toBeTruthy();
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
      '/me': { status: 200, body: patient },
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
