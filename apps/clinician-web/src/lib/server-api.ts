import 'server-only';
import { createApiClient, type Me } from '@step-ai/contracts';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { apiUrl } from './api-url';

/** An API client that acts as the signed-in person. The API makes every access decision. */
export async function serverApi() {
  const cookieHeader = (await cookies()).toString();
  return createApiClient({ baseUrl: apiUrl(), headers: { cookie: cookieHeader }, cache: 'no-store' });
}

/** The signed-in person, or a redirect to sign in. */
export async function requireSignedIn(): Promise<Me> {
  const { data, response } = await (await serverApi()).GET('/api/v1/me');
  if (response.status === 401) redirect('/sign-in');
  if (!data) throw new Error(`Could not load the signed-in user (${response.status})`);
  return data;
}

/** A clinician who has finished setting up sign-in, or a redirect to the right place. */
export async function requireClinician(): Promise<Me> {
  const me = await requireSignedIn();
  if (me.role !== 'clinician') redirect('/no-access');
  if (me.twoFactorSetupRequired) redirect('/two-factor/setup');
  return me;
}

/** Unwraps an API reply. Shows the "not found" page for records that are missing or out of reach. */
export function required<T>(reply: { data?: T; response: Response }): T {
  if (reply.response.status === 404) notFound();
  if (!reply.data) throw new Error(`The API replied with ${reply.response.status}`);
  return reply.data;
}
