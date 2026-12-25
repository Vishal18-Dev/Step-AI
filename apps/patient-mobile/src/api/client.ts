import { createApiClient } from '@step-ai/contracts';
import { tokenStore } from '@/session/token-store';
import { apiBaseUrl } from './base-url';

// The app identifies itself with a bearer token only. Without this, phones also store and send cookies.
export const credentials = 'omit' as const;

/** A weak connection can leave a request hanging. After this long, the app carries on without it. */
const TIMEOUT_MS = 15_000;

async function fetchWithTimeout(request: Request): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function apiClient(token?: string) {
  return createApiClient({
    baseUrl: apiBaseUrl(),
    credentials,
    fetch: fetchWithTimeout,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function signedInClient() {
  return apiClient((await tokenStore.read()) ?? undefined);
}

export type ApiFailure =
  | { error: 'signedOut' | 'unreachable' | 'tooManyAttempts' }
  | { error: 'failed'; status?: number }
  /** The API understood the request and refused it. The code says why. */
  | { error: 'refused'; code: string };

/** `savedAt` is set when the server could not answer and this is the phone's own copy. */
export type ApiResult<T> = { data: T; savedAt?: string } | ApiFailure;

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
    return response.status === 409 && code
      ? { error: 'refused', code }
      : { error: 'failed', status: response.status };
  } catch {
    return { error: 'unreachable' };
  }
}
