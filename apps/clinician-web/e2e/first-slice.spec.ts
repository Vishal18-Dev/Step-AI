import { randomUUID } from 'node:crypto';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import type { PerformedSession, Today } from '@step-ai/contracts';
import { generateSync } from 'otplib';

const password = process.env.SEED_PASSWORD ?? '';

async function signInAsClinicianB(page: Page) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('clinician.b@step-ai.example');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Set up your authenticator app' }).waitFor();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  const secret = await page.locator('p code').innerText();
  await page.getByLabel('6-digit code').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Turn on and continue' }).click();
  await page.getByRole('heading', { name: 'Your patients' }).waitFor();
}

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
  const prescribed = today.sessions[0]?.prescribed;
  if (!prescribed) throw new Error('No session is planned today');
  const now = () => new Date().toISOString();
  const started = await post(
    `/patients/${patientId}/sessions`,
    { id: randomUUID(), prescribedSessionId: prescribed.id, scheduledOn: today.date, startedAt: now() },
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
  await post(`${session}/submit`, { submittedAt: now() }, headers);
}

test.use({
  timezoneId: 'Asia/Kolkata',
  // Sign-in attempts are limited by address, and the tests in the other file run at the same time.
  extraHTTPHeaders: { 'x-forwarded-for': '192.0.2.2' },
});

test('a clinician adds a patient, assigns a program and sees the session they did', async ({
  page,
  playwright,
  baseURL,
}) => {
  await signInAsClinicianB(page);
  await page.getByRole('link', { name: 'Add patient' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Test Patient New');
  await page.getByRole('button', { name: 'Add patient' }).click();
  await expect(page.getByRole('heading', { name: 'Test Patient New' })).toBeVisible();

  await page.getByRole('button', { name: 'Create invitation code' }).click();
  const code = await page.getByLabel('Invitation code').innerText();
  expect(code).toMatch(/^\w{5}-\w{5}$/);

  await page.getByRole('link', { name: 'Create program' }).click();
  await page.getByLabel('Program name').fill('Test program');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  await page.getByLabel('First day').fill(today);
  await page.getByLabel('Number of weeks').fill('2');
  await page.getByLabel('Session name').fill('Test session');
  await page.getByLabel('Repetitions').fill('1');
  await page.getByRole('button', { name: 'Publish and assign' }).click();
  await expect(page.getByText('Choose at least one day.')).toBeVisible();
  // The form keeps what was typed when something is missing.
  await expect(page.getByLabel('Program name')).toHaveValue('Test program');
  for (const day of await page.getByRole('checkbox').all()) await day.check();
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
  await expect(page.getByRole('cell', { name: 'Completed' })).toBeVisible();
  await expect(page.getByText('Placeholder exercise: Done')).toBeVisible();
  await expect(page.getByText('Account: Active')).toBeVisible();
});
