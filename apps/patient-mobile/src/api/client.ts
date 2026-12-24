import { createApiClient } from '@step-ai/contracts';
import { tokenStore } from '@/session/token-store';
import { apiBaseUrl } from './base-url';

// The app identifies itself with a bearer token only. Without this, phones also store and send cookies.
export const credentials = 'omit' as const;

export function apiClient(token?: string) {
  return createApiClient({
    baseUrl: apiBaseUrl(),
    credentials,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function signedInClient() {
  return apiClient((await tokenStore.read()) ?? undefined);
}

export type ApiFailure =
  | { error: 'signedOut' | 'unreachable' | 'tooManyAttempts' | 'failed' }
  /** The API understood the request and refused it. The code says why. */
  | { error: 'refused'; code: string };

export type ApiResult<T> = { data: T } | ApiFailure;

/** Turns any reply, or no reply, into a result that a screen can show. */
export async function resultOf<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<ApiResult<T>> {
  try {
    const { data, error, response } = await request;
    if (data !== undefined) return { data };
    if (response.status === 401) return { error: 'signedOut' };
    if (response.status === 429) return { error: 'tooManyAttempts' };
    const code = (error as { error?: { code?: string } } | undefined)?.error?.code;
    return response.status === 409 && code ? { error: 'refused', code } : { error: 'failed' };
  } catch {
    return { error: 'unreachable' };
  }
}
