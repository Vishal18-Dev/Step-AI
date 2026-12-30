import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

let h: Harness;
let lead: string;
let clinicianB: string;
const NEW_PASSWORD = 'another-long-password';

beforeAll(async () => {
  h = await startHarness();
  lead = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  clinicianB = await h.signInWithTwoFactor(SYNTHETIC.clinicianB.email);
});
afterAll(() => h?.stop());

const team = async () => {
  const { body } = await h.get('/team', lead).expect(200);
  return body as { members: object[]; invitations: { id: string; name: string }[] };
};
const idOf = async (email: string): Promise<string> =>
  (await h.prisma.clinicianProfile.findFirstOrThrow({ where: { user: { email } } })).id;
const accept = (code: string, email: string) =>
  h.post('/staff-invitations/accept', { code, email, password: PASSWORD });
const useReset = (code: string, password = NEW_PASSWORD) =>
  h.post('/password-resets/use', { code, password });

describe('the clinical lead’s team', () => {
  const email = 'joiner@step-ai.example';

  it('is closed to everyone else', async () => {
    const patient = await h.signIn(SYNTHETIC.patientA.email);
    const id = await idOf(SYNTHETIC.clinicianB.email);
    for (const token of [clinicianB, patient]) {
      await h.get('/team', token).expect(403);
      await h.post('/team/invitations', { name: 'X' }, token).expect(403);
      await h.post(`/team/${id}/password-reset`, { lostAuthenticator: true }, token).expect(403);
      await h.post(`/team/${id}/active`, { isActive: false }, token).expect(403);
    }
    await h.get('/team').expect(401);
  });

  it('grows by invitation, without giving a lead’s access', async () => {
    const invited = await h
      .post('/team/invitations', { name: 'New Joiner', canApproveExercises: true }, lead)
      .expect(200);
    const { code } = invited.body;
    expect((await team()).invitations).toMatchObject([{ name: 'New Joiner' }]);
    // One kind of code cannot be used as another.
    await useReset(code).expect(409);
    await h.post('/invitations/activate', { code, email, password: PASSWORD }).expect(409);
    expect((await accept(code, SYNTHETIC.patientA.email).expect(409)).body.error.code).toBe('EMAIL_IN_USE');

    const both = await Promise.all([accept(code, email), accept(code, email)]);
    expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
    await accept(code, 'second@step-ai.example').expect(409);

    const token = await h.signInWithTwoFactor(email);
    expect((await h.get('/me', token).expect(200)).body).toMatchObject({
      name: 'New Joiner',
      role: 'clinician',
      canApproveExercises: false,
    });
    expect((await h.get('/patients', token).expect(200)).body.items).toEqual([]);
    const { members, invitations } = await team();
    expect(invitations).toEqual([]);
    expect(members).toContainEqual(expect.objectContaining({ email, isLead: false, isActive: true }));
  });

  it('can cancel an invitation, and an old one stops working', async () => {
    const cancelled = (await h.post('/team/invitations', { name: 'A' }, lead).expect(200)).body.code;
    const id = (await team()).invitations[0]?.id;
    await h.post(`/team/invitations/${id}/revoke`, {}, lead).expect(200);
    await h.post(`/team/invitations/${id}/revoke`, {}, lead).expect(404);
    await accept(cancelled, 'a@step-ai.example').expect(409);

    const expired = (await h.post('/team/invitations', { name: 'B' }, lead).expect(200)).body.code;
    await h.prisma.staffInvitation.updateMany({
      where: { usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await accept(expired, 'b@step-ai.example').expect(409);
  });

  it('can be locked out and let back in, but never a lead', async () => {
    const path = `/team/${await idOf(email)}`;
    const reset = (await h.post(`${path}/password-reset`, { lostAuthenticator: false }, lead).expect(200))
      .body;
    await h.post(`${path}/active`, { isActive: false }, lead).expect(200);
    await useReset(reset.code).expect(409);
    await h.post(`${path}/password-reset`, { lostAuthenticator: false }, lead).expect(409);
    await h.post(`${path}/active`, { isActive: true }, lead).expect(200);

    const own = `/team/${await idOf(SYNTHETIC.clinicianA.email)}`;
    await h.post(`${own}/active`, { isActive: false }, lead).expect(403);
    await h.post(`${own}/password-reset`, { lostAuthenticator: true }, lead).expect(403);
  });

  it('keeps the authenticator app unless it was lost too', async () => {
    const path = `/team/${await idOf(email)}/password-reset`;
    const first = (await h.post(path, { lostAuthenticator: false }, lead).expect(200)).body.code;
    await useReset(first).expect(200);
    const response = await h.passwordSignIn(email, NEW_PASSWORD).expect(200);
    expect(response.body.twoFactorRedirect).toBe(true);

    const second = (await h.post(path, { lostAuthenticator: true }, lead).expect(200)).body.code;
    await useReset(second).expect(200);
    const token = (await h.passwordSignIn(email, NEW_PASSWORD).expect(200)).headers['set-auth-token'];
    expect((await h.get('/me', token).expect(200)).body.twoFactorSetupRequired).toBe(true);
  });
});

describe('a patient who forgot their password', () => {
  it('gets a code from their own clinician, once, and is signed out elsewhere', async () => {
    const path = `/patients/${h.people.patientA.id}/password-reset`;
    const before = await h.signIn(SYNTHETIC.patientA.email);
    await h.post(path, {}, clinicianB).expect(404);
    await h.post(path, {}, before).expect(403);

    const replaced = (await h.post(path, {}, lead).expect(200)).body.code;
    const { code, email } = (await h.post(path, {}, lead).expect(200)).body;
    expect(email).toBe(SYNTHETIC.patientA.email);
    await useReset(replaced).expect(409);
    await useReset(code, 'short').expect(400);
    await h.get('/me', before).expect(200);

    await useReset(code).expect(200);
    await useReset(code).expect(409);
    await h.get('/me', before).expect(401);
    await h.passwordSignIn(email, PASSWORD).expect(401);
    await h.passwordSignIn(email, NEW_PASSWORD).expect(200);
    const stored = JSON.stringify(await h.prisma.passwordReset.findMany());
    expect(stored).not.toContain(code);
  });

  it('cannot get one before they have an account', async () => {
    const path = `/patients/${h.people.patientNotActivated.id}/password-reset`;
    expect((await h.post(path, {}, lead).expect(409)).body.error.code).toBe('NO_ACTIVE_ACCOUNT');
  });
});

it('lets a signed-in person change their password and signs out their other devices', async () => {
  const other = await h.signIn(SYNTHETIC.patientB.email);
  const token = await h.signIn(SYNTHETIC.patientB.email);
  const change = (currentPassword: string, newPassword: string) =>
    h.post('/auth/change-password', { currentPassword, newPassword, revokeOtherSessions: true }, token);
  const changes = () => h.prisma.auditLog.count({ where: { action: 'account.password_changed' } });

  await change('not-the-password', NEW_PASSWORD).expect(400);
  await change(PASSWORD, 'short').expect(400);
  expect(await changes()).toBe(0);
  const response = await change(PASSWORD, NEW_PASSWORD).expect(200);
  expect(await changes()).toBe(1);

  await h.get('/me', other).expect(401);
  await h.get('/me', response.headers['set-auth-token']).expect(200);
  await h.passwordSignIn(SYNTHETIC.patientB.email, NEW_PASSWORD).expect(200);
});
