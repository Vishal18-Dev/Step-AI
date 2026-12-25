import { randomUUID } from 'node:crypto';
import { type APIRequestContext, expect, test } from '@playwright/test';
import type { PerformedSession, Today } from '@step-ai/contracts';
import { expectAccessible, password, setUpAuthenticator, signIn } from './support';

/** Sends what the patient app sends. The app's own screens have their own tests. */
async function exerciseOnThePhone(request: APIRequestContext, code: string) {
  const email = `${randomUUID()}@step-ai.example`;
  const post = async (path: string, data: object, headers = {}) => {
    const response = await request.post(`/api/v1${path}`, { data, headers });
    expect(response.status(), path).toBe(200);
    return response;
  };
  await post('/invitations/activate', { code, email, password });
  const signIn = await post('/auth/sign-in/email', { email, password });
  const headers = { Authorization: `Bearer ${signIn.headers()['set-auth-token']}` };
  const get = async (path: string): Promise<unknown> =>
    (await request.get(`/api/v1${path}`, { headers })).json();

  const { patientId } = (await get('/me')) as { patientId: string };
  const today = (await get(`/patients/${patientId}/today`)) as Today;
  const prescribed = today.sessions.find((session) => session.prescribed.kind === 'session')?.prescribed;
  if (!prescribed) throw new Error('No session is planned today');
  const now = () => new Date().toISOString();
  const started = await post(
    `/patients/${patientId}/sessions`,
    {
      id: randomUUID(),
      prescribedSessionId: prescribed.id,
      scheduledOn: today.date,
      occurrence: 1,
      startedAt: now(),
    },
    headers,
  );
  const session = `/patients/${patientId}/sessions/${((await started.json()) as PerformedSession).id}`;
  for (const { id } of prescribed.exercises) {
    await post(
      `${session}/records`,
      { id: randomUUID(), prescribedExerciseId: id, result: 'done', recordedAt: now() },
      headers,
    );
  }
  await post(
    `${session}/submit`,
    { submittedAt: now(), difficulty: 'hard', comment: 'A synthetic comment' },
    headers,
  );
  await post(
    `/patients/${patientId}/discomfort-reports`,
    { id: randomUUID(), sessionId: null, optionIds: [], comment: 'A synthetic report', reportedAt: now() },
    headers,
  );
}

test.use({
  timezoneId: 'Asia/Kolkata',
  // Sign-in attempts are limited by address, and the tests in the other files run at the same time.
  extraHTTPHeaders: { 'x-forwarded-for': '192.0.2.2' },
});

test('a clinician adds a patient, assigns a program and sees the session they did', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.goto('/sign-in');
  await expectAccessible(page);
  await signIn(page, 'clinician.b@step-ai.example');
  await page.getByRole('heading', { name: 'Set up your authenticator app' }).waitFor();
  await expectAccessible(page);
  await setUpAuthenticator(page);
  await page.getByRole('link', { name: 'Add patient' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Wrong Name');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Add patient' }).click();
  await expect(page.getByRole('heading', { name: 'Wrong Name' })).toBeVisible();
  await page.getByRole('link', { name: 'Correct name or timezone' }).click();
  await expect(page.getByLabel('Timezone')).toHaveValue(/^Asia\/(Kolkata|Calcutta)$/);
  await expectAccessible(page);
  await page.getByLabel('Name', { exact: true }).fill('Test Patient New');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Test Patient New' })).toBeVisible();

  await page.getByRole('button', { name: 'Create invitation code' }).click();
  const code = await page.getByLabel('Invitation code').innerText();
  expect(code).toMatch(/^\w{5}-\w{5}$/);
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Create program' }).click();
  await page.getByLabel('Program name').fill('Test program');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  await page.getByLabel('First day').fill(today);
  await page.getByLabel('Number of weeks').fill('2');
  await page.getByLabel('Session name').fill('Test session');
  await page.getByRole('combobox', { name: 'Exercise' }).selectOption('Placeholder exercise');
  await page.getByRole('button', { name: 'Review program' }).click();
  await expect(page.getByText('Test session: choose at least one day.')).toBeVisible();
  await expect(page.getByText('Test session, exercise 1: give repetitions or a duration.')).toBeVisible();
  // The form keeps what was typed when something is missing.
  await expect(page.getByLabel('Program name')).toHaveValue('Test program');
  await expectAccessible(page);
  await page.getByLabel('Repetitions').fill('1');
  for (const day of await page.getByRole('checkbox').all()) await day.check();

  await page.getByRole('button', { name: 'Copy session' }).click();
  const snack = page.getByRole('group', { name: 'Session 2' });
  await snack.getByLabel('Session name').fill('Test snack');
  await snack.getByLabel('Type').selectOption('Exercise snack');
  await snack.getByLabel('Times a day').fill('3');
  await page.getByRole('button', { name: 'Review program' }).click();
  await expect(page.getByText('Exercise snack, 3 times a day')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Publish and assign' }).click();
  await expect(page.getByText('Version 1')).toBeVisible();
  await expect(page.getByText('Nothing recorded yet.')).toBeVisible();

  const phone = await playwright.request.newContext({ baseURL });
  await exerciseOnThePhone(phone, code);
  const reused = await phone.post('/api/v1/invitations/activate', {
    data: { code, email: `${randomUUID()}@step-ai.example`, password },
  });
  expect(reused.status()).toBe(409);
  await phone.dispose();

  await page.reload();
  await expect(page.getByRole('cell', { name: 'Completed', exact: true })).toBeVisible();
  await expect(page.getByText('Placeholder exercise: Done')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Hard “A synthetic comment”' })).toBeVisible();
  await expect(page.getByText('“A synthetic report”')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Week of/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: '1 of 1 completed' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'All patients' }).click();
  const row = page.getByRole('row', { name: /Test Patient New/ });
  await expect(row).toContainText('1 of 1 completed');
  await expect(row).toContainText('1 to review');
  await expectAccessible(page);
  await row.getByRole('link').click();
  await page.getByRole('button', { name: 'Mark as reviewed' }).click();
  await expect(page.getByText(/^Reviewed by Test Clinician B/)).toBeVisible();
  await page.getByRole('link', { name: /^Week of/ }).click();
  await expect(page.getByText('Test session: Completed')).toBeVisible();
  await expect(page.getByText('Test snack 1: Planned').first()).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Test Patient New' }).click();
  await expect(page.getByText('Account: Active')).toBeVisible();
});
