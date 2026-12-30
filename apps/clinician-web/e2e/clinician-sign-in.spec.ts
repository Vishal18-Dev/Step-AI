import { type BrowserContextOptions, expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { expectAccessible, password, setUpAuthenticator, signIn } from './support';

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
  const page = await (await browser.newContext({ storageState: clinicianA })).newPage();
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
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save draft' }).click();

  await expect(page.getByRole('heading', { name: 'Draft' })).toBeVisible();
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved by Test Clinician A')).toBeVisible();
  const photo = page.getByRole('img', { name: 'A test image' });
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);

  await expectAccessible(page);
  await page.getByRole('link', { name: 'Change exercise' }).click();
  await page.getByLabel('Instructions for the patient').fill('Better instructions');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Better instructions')).toBeVisible();
  await expect(page.getByText('Test instructions')).toBeVisible();

  await page.getByRole('link', { name: 'Exercises' }).click();
  await expect(page.getByRole('cell', { name: 'Approved, with a draft change' })).toBeVisible();
  await expectAccessible(page);
  await page.close();
});

test('a clinician builds, publishes, revises and copies a twelve-week program', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: clinicianA })).newPage();
  await page.goto('/patients?search=patient+a');
  await page.getByRole('link', { name: 'Test Patient A' }).click();
  await page.getByRole('link', { name: 'Create program' }).click();
  await page.getByLabel('Program name').fill('Twelve weeks');
  await page.getByLabel('First day').fill('2026-01-05');
  await page.getByLabel('Number of weeks').fill('12');

  const session = (number: number) => page.getByRole('group', { name: `Session ${number}`, exact: true });
  await session(1).getByLabel('Session name').fill('First part');
  await expect(session(1).getByLabel('To week')).toHaveValue('12');
  await session(1).getByLabel('To week').fill('4');
  await session(1).getByLabel('Mon').check();
  await session(1).getByLabel('Thu').check();
  await session(1).getByRole('combobox', { name: 'Exercise' }).selectOption('Placeholder exercise');
  await session(1).getByLabel('Repetitions').fill('1');
  await session(1).getByRole('button', { name: 'Add exercise' }).click();
  await session(1).getByRole('combobox', { name: 'Exercise' }).nth(1).selectOption('Test exercise');
  await session(1).getByLabel('Duration (seconds)').nth(1).fill('2');
  await session(1).getByRole('button', { name: 'Move exercise 2 up' }).click();

  // Later parts start as copies of the first.
  for (const [number, name, from, to] of [
    [2, 'Second part', '5', '8'],
    [3, 'Third part', '9', '12'],
  ] as const) {
    await session(number - 1)
      .getByRole('button', { name: 'Copy session' })
      .click();
    await session(number).getByLabel('Session name').fill(name);
    await session(number).getByLabel('From week').fill(from);
    await session(number).getByLabel('To week').fill(to);
  }
  await page.getByRole('button', { name: 'Review program' }).click();
  await expect(page.getByText('Weeks 9 to 12')).toBeVisible();
  await page.getByRole('button', { name: 'Publish and assign' }).click();
  await expect(page.getByText('Version 1 · 12 weeks from Jan 5, 2026')).toBeVisible();
  await expect(page.getByRole('listitem').first()).toContainText('Test exercise');

  await page.getByRole('link', { name: 'Change program' }).click();
  await expect(page.getByLabel('First day')).toHaveValue('2026-01-05');
  await session(3).getByRole('button', { name: 'Remove exercise 2' }).click();
  await session(3).getByLabel('Sets').fill('3');
  await page.getByRole('button', { name: 'Review program' }).click();
  await page.getByRole('button', { name: 'Publish and assign' }).click();
  await expect(page.getByText('Version 2 · 12 weeks')).toBeVisible();
  await expect(page.getByText('3 sets')).toBeVisible();

  await page.getByRole('link', { name: 'Version 1: Twelve weeks' }).click();
  await expect(page.getByRole('heading', { name: 'Program version 1' })).toBeVisible();
  await expect(page.getByText('3 sets')).toHaveCount(0);
  await expectAccessible(page);

  await page.goto('/patients?search=not+activated');
  await page.getByRole('link', { name: 'Test Patient C' }).click();
  await page.getByRole('link', { name: 'Create program' }).click();
  await page.getByRole('link', { name: "Copy another patient's program" }).click();
  await page.getByRole('link', { name: 'Test Patient A' }).click();
  await expect(page.getByLabel('Program name')).toHaveValue('Twelve weeks');
  // The other patient's first day is not carried over.
  await expect(page.getByLabel('First day')).toHaveValue('');
  await expect(session(3).getByLabel('Sets')).toHaveValue('3');
  await page.close();
});

test('a patient is sent to the phone app instead', async ({ page }) => {
  await signIn(page, 'patient.a@step-ai.example');
  await expect(page.getByRole('heading', { name: 'This website is for clinicians' })).toBeVisible();
  await expectAccessible(page);
});

test('a clinical lead invites a clinician, who joins and later recovers their account', async ({
  browser,
}) => {
  const newPassword = 'another-long-password';
  const lead = await (await browser.newContext({ storageState: clinicianA })).newPage();
  await lead.goto('/patients');
  await lead.getByRole('link', { name: 'Team' }).click();
  await lead.getByLabel('Name, as patients will see it').fill('New Joiner');
  await lead.getByRole('button', { name: 'Create invitation link' }).click();
  const link = await lead.getByText('/join#').innerText();
  await expect(lead.getByRole('button', { name: 'Cancel the invitation for New Joiner' })).toBeVisible();
  await expectAccessible(lead);

  const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '192.0.2.3' } });
  const page = await context.newPage();
  const email = 'new.joiner@step-ai.example';
  await page.goto(link);
  await expect(page.getByLabel('Invitation code')).toHaveValue(link.split('#')[1] ?? '');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^New password/).fill(password);
  await page.getByLabel('Repeat the new password').fill(`${password}x`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('The two passwords are not the same.')).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('Repeat the new password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await setUpAuthenticator(page);
  await expect(page.getByRole('link', { name: 'Team' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel(/^New password/).fill(newPassword);
  await page.getByLabel('Repeat the new password').fill(newPassword);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your password is changed.')).toBeVisible();
  // This browser stays signed in.
  await page.goto('/patients');
  await expect(page.getByRole('heading', { name: 'Your patients' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();

  await lead.reload();
  await expect(lead.getByRole('button', { name: /^Cancel the invitation/ })).toHaveCount(0);
  const row = lead.getByRole('row', { name: /New Joiner/ });
  await row.getByRole('button', { name: 'Password and authenticator reset code' }).click();
  const code = await row.getByLabel('Reset code for New Joiner').innerText();
  await expectAccessible(lead);

  await page.getByRole('link', { name: 'I forgot my password' }).click();
  await page.getByLabel('Reset code').fill(code);
  await page.getByLabel(/^New password/).fill(password);
  await page.getByLabel('Repeat the new password').fill(password);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByText('Your new password is saved')).toBeVisible();
  await signIn(page, email);
  await page.getByRole('heading', { name: 'Set up your authenticator app' }).waitFor();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  const backupCode = await page.getByRole('listitem').first().innerText();
  const secret = await page.locator('p code').innerText();
  await page.getByLabel('6-digit code').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Turn on and continue' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();

  await signIn(page, email);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(backupCode);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Your patients' })).toBeVisible();

  await row.getByRole('button', { name: 'Lock out' }).click();
  await row.getByRole('button', { name: 'Yes, lock out' }).click();
  await expect(row.getByText('Locked out')).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/sign-in/);
});

test('a clinician gives a patient a code for a forgotten password', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: clinicianA })).newPage();
  await page.goto('/patients?search=patient+a');
  await page.getByRole('link', { name: 'Test Patient A' }).click();
  await page.getByRole('button', { name: 'Create reset code' }).click();
  await expect(page.getByLabel('Reset code')).toHaveText(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
  await expect(page.getByText('They sign in with patient.a@step-ai.example.')).toBeVisible();
  await expectAccessible(page);
});

const SMALL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
