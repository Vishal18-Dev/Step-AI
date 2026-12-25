import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Accounts } from '../src/accounts/accounts.js';
import { AuditService } from '../src/audit/audit.service.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

let h: Harness;
let accounts: Accounts;
let clinicianA: string;
let clinicianB: string;
let patientA: string;

beforeAll(async () => {
  h = await startHarness();
  // With the API's own limited role, as on a server.
  accounts = new Accounts(h.app.get(PrismaService), h.app.get(AuditService));
  clinicianA = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  clinicianB = await h.signInWithTwoFactor(SYNTHETIC.clinicianB.email);
  patientA = await h.signIn(SYNTHETIC.patientA.email);
});
afterAll(() => h?.stop());

const actionsOn = async (targetId: string) =>
  (await h.prisma.auditLog.findMany({ where: { targetId }, orderBy: { id: 'asc' } })).map(
    ({ action }) => action,
  );

describe('commands for the operator', () => {
  const email = 'new.lead@step-ai.example';

  it('add a clinician, who must still set up an authenticator app', async () => {
    const input = { email: 'New.Lead@step-ai.example', name: 'Test Lead', canApproveExercises: true };
    const password = await accounts.addClinician(input);
    const response = await h.passwordSignIn(email, password).expect(200);
    const token = response.headers['set-auth-token'] as string;
    const me = (await h.get('/me', token).expect(200)).body;
    expect(me).toMatchObject({ role: 'clinician', canApproveExercises: true, twoFactorSetupRequired: true });
    await h.get('/patients', token).expect(403);
    await expect(accounts.addClinician(input)).rejects.toThrow('already has an account');
  });

  it('change who approves exercises, at once', async () => {
    await accounts.setApprover(SYNTHETIC.clinicianB.email, true);
    expect((await h.get('/me', clinicianB).expect(200)).body.canApproveExercises).toBe(true);
    await accounts.setApprover(SYNTHETIC.clinicianB.email, false);
    expect((await h.get('/me', clinicianB).expect(200)).body.canApproveExercises).toBe(false);
    await expect(accounts.setApprover(SYNTHETIC.patientA.email, true)).rejects.toThrow('No clinician');
  });

  it('sign a deactivated person out, and let them back in', async () => {
    const password = await accounts.resetSignIn(email);
    const token = (await h.passwordSignIn(email, password).expect(200)).headers['set-auth-token'] as string;
    await accounts.setActive(email, false);
    await h.get('/me', token).expect(401);
    await accounts.setActive(email, true);
    const again = await h.passwordSignIn(email, password).expect(200);
    await h.get('/me', again.headers['set-auth-token']).expect(200);

    const { id } = await h.prisma.user.findUniqueOrThrow({ where: { email } });
    expect(await actionsOn(id)).toEqual([
      'account.created',
      'account.sign_in_reset',
      'account.deactivated',
      'account.reactivated',
    ]);
  });

  it('replace a lost password and authenticator app', async () => {
    const password = await accounts.resetSignIn(SYNTHETIC.clinicianB.email);
    await h.get('/me', clinicianB).expect(401);
    await h.passwordSignIn(SYNTHETIC.clinicianB.email, PASSWORD).expect(401);
    const { headers } = await h.passwordSignIn(SYNTHETIC.clinicianB.email, password).expect(200);
    const me = await h.get('/me', headers['set-auth-token']).expect(200);
    expect(me.body.twoFactorSetupRequired).toBe(true);
  });

  it('copy everything about one patient, without secrets or anyone else', async () => {
    const copy = JSON.stringify(await accounts.exportPatient(h.people.patientA.id));
    expect(copy).toContain(SYNTHETIC.patientA.email);
    expect(copy).toContain('Test Clinician A');
    expect(copy).not.toContain('Test Patient B');
    expect(copy).not.toMatch(/password|codeHash|"token"/i);
    await expect(accounts.exportPatient(randomUUID())).rejects.toThrow('no patient');
  });

  it('move patients to another clinician', async () => {
    const path = `/patients/${h.people.patientA.id}`;
    await h.get(path, clinicianA).expect(200);
    expect(await accounts.transferPatients(SYNTHETIC.clinicianA.email, email)).toBe(2);
    await h.get(path, clinicianA).expect(404);
    expect(await accounts.transferPatients(email, SYNTHETIC.clinicianA.email)).toBe(2);
    await h.get(path, clinicianA).expect(200);
  });
});

it('lets only their own clinician correct a patient’s name and timezone', async () => {
  const path = `/patients/${h.people.patientA.id}/details`;
  const details = { displayName: 'Corrected Name', timezone: 'Europe/London' };
  await h.post(path, details, patientA).expect(403);
  await h.post(`/patients/${h.people.patientB.id}/details`, details, clinicianA).expect(404);
  await h.post(path, { ...details, timezone: 'Nowhere' }, clinicianA).expect(400);
  expect((await h.post(path, details, clinicianA).expect(200)).body).toMatchObject(details);
  expect((await h.get('/me', patientA).expect(200)).body.name).toBe('Corrected Name');
  expect(await actionsOn(h.people.patientA.id)).toContain('patient.corrected');

  // A patient who has no account yet can be corrected too.
  await h.post(`/patients/${h.people.patientNotActivated.id}/details`, details, clinicianA).expect(200);
});
