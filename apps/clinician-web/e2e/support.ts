import type { Page } from '@playwright/test';
import { generateSync } from 'otplib';

export const password = process.env.SEED_PASSWORD ?? '';
if (!password) throw new Error('Set SEED_PASSWORD to the password printed by pnpm db:seed');

export async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Continues after a clinician's first sign-in. Returns the authenticator app's secret. */
export async function setUpAuthenticator(page: Page): Promise<string> {
  await page.getByRole('heading', { name: 'Set up your authenticator app' }).waitFor();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  const secret = await page.locator('p code').innerText();
  await page.getByLabel('6-digit code').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Turn on and continue' }).click();
  await page.getByRole('heading', { name: 'Your patients' }).waitFor();
  return secret;
}
