import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { KEY, openApp, patient, serve } from './support';
import type * as Support from './support';

jest.mock('expo-secure-store', () => jest.requireActual<typeof Support>('./support').fakeSecureStore());

const today = `/patients/${patient.patientId}/today`;
const noProgram = { status: 200, body: { date: '2026-01-05', program: null, sessions: [] } };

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
    [today]: noProgram,
  });
  await openApp();
  await submitSignIn();

  expect(await screen.findByText('Hello, Test Patient A')).toBeTruthy();
  expect(await screen.findByText('No program yet')).toBeTruthy();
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
  expect(calls.map(({ path }) => path)).toContain('/auth/sign-out');
  expect(await SecureStore.getItemAsync(KEY)).toBeNull();
});

it('keeps the saved session when the phone is offline, and recovers', async () => {
  await SecureStore.setItemAsync(KEY, 'token-3');
  serve({ '/me': 'offline' });
  await openApp();
  const retry = await screen.findByRole('button', { name: 'Try again' });
  expect(await SecureStore.getItemAsync(KEY)).toBe('token-3');

  serve({ '/me': { status: 200, body: patient }, [today]: noProgram });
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
