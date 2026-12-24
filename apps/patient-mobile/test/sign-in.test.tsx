import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('expo-secure-store', () => {
  const values = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void values.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void values.delete(key)),
  };
});

const KEY = 'step-ai.session';
const patient = {
  name: 'Test Patient A',
  role: 'patient',
  patientId: '4b4a5f3e-6f3f-4a55-9d2b-0d3a3f1c2b11',
  clinicianId: null,
  twoFactorSetupRequired: false,
};

type Reply = { status: number; body?: object; token?: string } | 'offline';

/** Answers requests by path. Anything unexpected fails the test. */
function serve(replies: Record<string, Reply>) {
  const calls: string[] = [];
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname.replace(
      '/api/v1',
      '',
    );
    calls.push(path);
    const reply = replies[path];
    if (!reply) throw new Error(`Unexpected request to ${path}`);
    if (reply === 'offline') throw new TypeError('Network request failed');
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: {
        'Content-Type': 'application/json',
        ...(reply.token ? { 'set-auth-token': reply.token } : {}),
      },
    });
  }) as typeof fetch;
  return calls;
}

async function openApp() {
  await renderRouter('./src/app');
}

async function submitSignIn() {
  await fireEvent.changeText(await screen.findByLabelText('Email'), 'patient.a@step-ai.example');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'synthetic-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:4000';
  await SecureStore.deleteItemAsync(KEY);
});

it('signs a patient in, keeps the session securely, and signs out', async () => {
  serve({
    '/auth/sign-in/email': { status: 200, token: 'token-1' },
    '/me': { status: 200, body: patient },
    '/auth/sign-out': { status: 200 },
  });
  await openApp();
  await submitSignIn();

  expect(await screen.findByText('Hello, Test Patient A')).toBeTruthy();
  expect(await SecureStore.getItemAsync(KEY)).toBe('token-1');

  await fireEvent.press(screen.getByText('Profile'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
  expect(await screen.findByLabelText('Email')).toBeTruthy();
  expect(await SecureStore.getItemAsync(KEY)).toBeNull();
});

it('explains a wrong password', async () => {
  serve({ '/auth/sign-in/email': { status: 401 } });
  await openApp();
  await submitSignIn();
  expect(await screen.findByText('That email and password do not match an account.')).toBeTruthy();
});

it('turns away staff and ends their session', async () => {
  const calls = serve({
    '/auth/sign-in/email': { status: 200, token: 'token-2' },
    '/me': { status: 200, body: { ...patient, role: 'clinician' } },
    '/auth/sign-out': { status: 200 },
  });
  await openApp();
  await submitSignIn();
  expect(await screen.findByText(/This app is for patients/)).toBeTruthy();
  expect(calls).toContain('/auth/sign-out');
  expect(await SecureStore.getItemAsync(KEY)).toBeNull();
});

it('keeps the saved session when the phone is offline, and recovers', async () => {
  await SecureStore.setItemAsync(KEY, 'token-3');
  serve({ '/me': 'offline' });
  await openApp();
  const retry = await screen.findByRole('button', { name: 'Try again' });
  expect(await SecureStore.getItemAsync(KEY)).toBe('token-3');

  serve({ '/me': { status: 200, body: patient } });
  await act(() => fireEvent.press(retry));
  await waitFor(() => expect(screen.getByText('Hello, Test Patient A')).toBeTruthy());
});

it('forgets a session the server has ended', async () => {
  await SecureStore.setItemAsync(KEY, 'token-4');
  serve({ '/me': { status: 401 } });
  await openApp();
  expect(await screen.findByLabelText('Email')).toBeTruthy();
  expect(await SecureStore.getItemAsync(KEY)).toBeNull();
});
