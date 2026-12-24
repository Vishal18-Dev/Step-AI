import { createApiClient, type Me } from '@step-ai/contracts';
import { apiBaseUrl } from './base-url';

export type SignInError = 'rejected' | 'tooManyAttempts' | 'notAPatient' | 'unreachable' | 'failed';

// The app identifies itself with a bearer token only. Without this, phones also store and send cookies.
const credentials = 'omit' as const;

async function authRequest(path: string, init: { token?: string; body?: object }): Promise<Response> {
  return fetch(`${apiBaseUrl()}/api/v1/auth${path}`, {
    method: 'POST',
    credentials,
    headers: {
      'Content-Type': 'application/json',
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: JSON.stringify(init.body ?? {}),
  });
}

export async function requestToken(
  email: string,
  password: string,
): Promise<{ token: string } | { error: SignInError }> {
  let response: Response;
  try {
    response = await authRequest('/sign-in/email', { body: { email, password } });
  } catch {
    return { error: 'unreachable' };
  }
  if (response.status === 401) return { error: 'rejected' };
  if (response.status === 429) return { error: 'tooManyAttempts' };
  if (!response.ok) return { error: 'failed' };

  const body = (await response.json()) as { twoFactorRedirect?: boolean };
  if (body.twoFactorRedirect) return { error: 'notAPatient' };
  const token = response.headers.get('set-auth-token');
  return token ? { token } : { error: 'failed' };
}

/** Ends the session on the server. Signing out of the phone must work even if this fails. */
export async function revokeToken(token: string): Promise<void> {
  try {
    await authRequest('/sign-out', { token });
  } catch {
    // Offline: the session still expires on the server by itself.
  }
}

export async function fetchMe(token: string): Promise<Me | 'signed-out' | 'unreachable'> {
  const client = createApiClient({
    baseUrl: apiBaseUrl(),
    credentials,
    headers: { Authorization: `Bearer ${token}` },
  });
  try {
    const { data, response } = await client.GET('/api/v1/me');
    if (data) return data;
    return response.status === 401 ? 'signed-out' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}
