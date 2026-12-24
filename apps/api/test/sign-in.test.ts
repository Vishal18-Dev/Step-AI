import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startHarness();
});
afterAll(() => h?.stop());

describe('sign-in', () => {
  it('refuses protected routes without a session, or with a made-up one', async () => {
    const none = await h.get('/me').expect(401);
    expect(none.body.error.code).toBe('UNAUTHENTICATED');
    await h.get('/me', 'made-up-token').expect(401);
  });

  it('rejects a wrong password and an unknown address in the same way', async () => {
    const wrong = await h.passwordSignIn(SYNTHETIC.patientA.email, 'not-the-password').expect(401);
    const unknown = await h.passwordSignIn('nobody@step-ai.example').expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('does not let anyone register themselves', async () => {
    await h
      .http()
      .post('/api/v1/auth/sign-up/email')
      .send({ email: 'intruder@step-ai.example', password: PASSWORD, name: 'X', role: 'admin' })
      .expect(400);
    expect(await h.prisma.user.count({ where: { email: 'intruder@step-ai.example' } })).toBe(0);
  });

  it('does not let a user change their own role', async () => {
    const token = await h.signIn(SYNTHETIC.patientA.email);
    await h.http().post('/api/v1/auth/update-user').auth(token, { type: 'bearer' }).send({ role: 'admin' });
    const { body } = await h.get('/me', token).expect(200);
    expect(body.role).toBe('patient');
  });

  it('ends the session on sign-out', async () => {
    const token = await h.signIn(SYNTHETIC.patientA.email);
    await h.http().post('/api/v1/auth/sign-out').auth(token, { type: 'bearer' }).expect(200);
    await h.get('/me', token).expect(401);
  });

  it('blocks a deactivated account even if it is already signed in', async () => {
    const token = await h.signIn(SYNTHETIC.patientB.email);
    await h.get('/me', token).expect(200);
    await h.prisma.user.update({
      where: { email: SYNTHETIC.patientB.email },
      data: { deactivatedAt: new Date() },
    });
    await h.get('/me', token).expect(401);
  });

  it('records each new session in the audit log', async () => {
    await h.signIn(SYNTHETIC.patientA.email);
    const entry = await h.prisma.auditLog.findFirst({ where: { action: 'auth.session_created' } });
    expect(entry?.actorUserId).toBeTruthy();
  });
});

describe('two-factor sign-in for staff', () => {
  it('keeps clinicians out of patient data until they set it up', async () => {
    const token = await h.signIn(SYNTHETIC.clinicianB.email);
    const me = await h.get('/me', token).expect(200);
    expect(me.body.twoFactorSetupRequired).toBe(true);
    const patients = await h.get('/patients', token).expect(403);
    expect(patients.body.error.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
  });

  it('cannot be marked as done without an authenticator app', async () => {
    const token = await h.signIn(SYNTHETIC.clinicianB.email);
    const post = (path: string, body: object) =>
      h.http().post(`/api/v1/auth${path}`).auth(token, { type: 'bearer' }).send(body);

    await post('/two-factor/enable', { password: PASSWORD, method: 'otp' }).expect(400);
    await post('/update-user', { twoFactorEnabled: true });
    // Asking for a secret without proving a code from it is not enough either.
    await post('/two-factor/enable', { password: PASSWORD }).expect(200);
    await h.get('/patients', token).expect(403);
  });

  it('gives no session for a password alone once it is set up', async () => {
    await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
    const response = await h.passwordSignIn(SYNTHETIC.clinicianA.email).expect(200);
    expect(response.body.twoFactorRedirect).toBe(true);
    const token = response.headers['set-auth-token'];
    if (token) await h.get('/me', token).expect(401);
  });
});
