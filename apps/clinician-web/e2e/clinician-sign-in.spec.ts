import { type BrowserContextOptions, expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { setUpAuthenticator, signIn } from './support';

// Sign-in attempts are limited by address, and the tests in the other files run at the same time.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': '192.0.2.1' } });
test.describe.configure({ mode: 'serial' });

/** Clinician A's session, kept so that the later tests need not sign in again. */
let clinicianA: BrowserContextOptions['storageState'];

test('a clinician sets up an authenticator app and sees only their own patients', async ({ page }) => {
  await page.goto('/patients');
  await expect(page).toHaveURL(/sign-in/);

  await signIn(page, 'clinician.a@step-ai.example');
  const secret = await setUpAuthenticator(page);
  await expect(page.getByRole('cell', { name: 'Test Patient A' })).toBeVisible();
  await expect(page.getByText('Test Patient B')).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/sign-in/);

  await signIn(page, 'clinician.a@step-ai.example');
  await page.getByLabel('6-digit code').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Your patients' })).toBeVisible();
  clinicianA = await page.context().storageState();
});

test('a clinical lead adds an exercise with a photo, approves it and changes it', async ({ browser }) => {
  const page = await browser.newPage({ storageState: clinicianA });
  await page.goto('/exercises');
  await page.getByRole('link', { name: 'Add exercise' }).click();
  await page.getByLabel('Name').fill('Test exercise');
  await page.getByLabel('Instructions for the patient').fill('Test instructions');

  const chooser = page.getByLabel('Add a photo or video');
  await chooser.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not a photo') });
  await expect(page.getByText("This file can't be used.")).toBeVisible();
  await chooser.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: SMALL_PNG });
  await expect(page.getByRole('img', { name: 'Preview' })).toBeVisible();
  await page.getByLabel('Describe what it shows').fill('A test image');
  await page.getByRole('button', { name: 'Save draft' }).click();

  await expect(page.getByRole('heading', { name: 'Draft' })).toBeVisible();
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved by Test Clinician A')).toBeVisible();
  const photo = page.getByRole('img', { name: 'A test image' });
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);

  await page.getByRole('link', { name: 'Change exercise' }).click();
  await page.getByLabel('Instructions for the patient').fill('Better instructions');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Better instructions')).toBeVisible();
  await expect(page.getByText('Test instructions')).toBeVisible();

  await page.getByRole('link', { name: 'Exercises' }).click();
  await expect(page.getByRole('cell', { name: 'Approved, with a draft change' })).toBeVisible();
  await page.close();
});

test('a patient is sent to the phone app instead', async ({ page }) => {
  await signIn(page, 'patient.a@step-ai.example');
  await expect(page.getByRole('heading', { name: 'This website is for clinicians' })).toBeVisible();
});

const SMALL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
