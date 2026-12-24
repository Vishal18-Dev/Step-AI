import { renderRouter } from 'expo-router/testing-library';

export const KEY = 'step-ai.session';
export const patient = {
  name: 'Test Patient A',
  role: 'patient',
  patientId: '4b4a5f3e-6f3f-4a55-9d2b-0d3a3f1c2b11',
  clinicianId: null,
  canApproveExercises: false,
  twoFactorSetupRequired: false,
};

export type Reply = { status: number; body?: object; token?: string } | 'offline';
export interface Call {
  path: string;
  body: Record<string, string>;
}

/** Answers requests by path. Anything unexpected fails the test. */
export function serve(replies: Record<string, Reply | ((body: Record<string, string>) => Reply)>) {
  const calls: Call[] = [];
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(request.url).pathname.replace('/api/v1', '');
    const text = request.method === 'GET' ? '' : await request.text();
    const body = text ? JSON.parse(text) : {};
    calls.push({ path, body });
    const found = replies[path];
    if (!found) throw new Error(`Unexpected request to ${path}`);
    const reply = typeof found === 'function' ? found(body) : found;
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

export async function openApp() {
  await renderRouter('./src/app');
}

/** Stands in for the phone's keychain. */
export function fakeSecureStore() {
  const values = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void values.set(key, value),
    deleteItemAsync: async (key: string) => void values.delete(key),
  };
}
