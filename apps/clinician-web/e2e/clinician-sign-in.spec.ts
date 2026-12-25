import { expect, type Page, test } from '@playwright/test';
import { generateSync } from 'otplib';

const password = process.env.SEED_PASSWORD ?? '';

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

// Sign-in attempts are limited by address, and the tests in the other file run at the same time.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': '192.0.2.1' } });

test.beforeAll(() => {
  if (!password) throw new Error('Set SEED_PASSWORD to the password printed by pnpm db:seed');
});

test('a clinician sets up an authenticator app and sees only their own patients', async ({ page }) => {
  await page.goto('/patients');
  await expect(page).toHaveURL(/sign-in/);

  await signIn(page, 'clinician.a@step-ai.example');
  await expect(page.getByRole('heading', { name: 'Set up your authenticator app' })).toBeVisible();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();

  const secret = await page.locator('p code').innerText();
  const enterCode = async () => page.getByLabel('6-digit code').fill(generateSync({ secret }));
  await enterCode();
  await page.getByRole('button', { name: 'Turn on and continue' }).click();

  await expect(page.getByRole('cell', { name: 'Test Patient A' })).toBeVisible();
  await expect(page.getByText('Test Patient B')).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/sign-in/);

  await signIn(page, 'clinician.a@step-ai.example');
  await enterCode();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Your patients' })).toBeVisible();
});

test('a patient is sent to the phone app instead', async ({ page }) => {
  await signIn(page, 'patient.a@step-ai.example');
  await expect(page.getByRole('heading', { name: 'This website is for clinicians' })).toBeVisible();
});
