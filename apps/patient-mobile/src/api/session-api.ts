import type { Me } from '@step-ai/contracts';
import { apiBaseUrl } from './base-url';
import { withCopy } from '@/offline/cache';
import { apiClient, credentials, resultOf } from './client';

export type SignInError = 'rejected' | 'tooManyAttempts' | 'notAPatient' | 'unreachable' | 'failed';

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

export type ChangePasswordError = 'wrongPassword' | 'tooManyAttempts' | 'unreachable' | 'failed';

/** Ends every session of this person and returns a new one for this phone. */
export async function changePassword(
  token: string,
  input: { currentPassword: string; newPassword: string },
): Promise<{ token: string } | { error: ChangePasswordError }> {
  let response: Response;
  try {
    response = await authRequest('/change-password', {
      token,
      body: { ...input, revokeOtherSessions: true },
    });
  } catch {
    return { error: 'unreachable' };
  }
  if (response.status === 429) return { error: 'tooManyAttempts' };
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { code?: string };
    return { error: body.code === 'INVALID_PASSWORD' ? 'wrongPassword' : 'failed' };
  }
  const newToken = response.headers.get('set-auth-token');
  return newToken ? { token: newToken } : { error: 'failed' };
}

/** Ends the session on the server. Signing out of the phone must work even if this fails. */
export async function revokeToken(token: string): Promise<void> {
  try {
    await authRequest('/sign-out', { token });
  } catch {
    // Offline: the session still expires on the server by itself.
  }
}

/** Who is signed in. Without a connection, who was signed in the last time the server was asked. */
export async function fetchMe(token: string): Promise<Me | 'signed-out' | 'unreachable'> {
  const result = await withCopy('me', resultOf(apiClient(token).GET('/api/v1/me')));
  if ('data' in result) return result.data;
  return result.error === 'signedOut' ? 'signed-out' : 'unreachable';
}
