import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { type Harness, startHarness } from './support/harness.js';

let h: Harness;
let patientA: string;
let clinicianA: string;
let admin: string;

beforeAll(async () => {
  h = await startHarness();
  patientA = await h.signIn(SYNTHETIC.patientA.email);
  clinicianA = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  admin = await h.signInWithTwoFactor(SYNTHETIC.admin.email);
});
afterAll(() => h?.stop());

const patientPath = (patient: { id: string }) => `/patients/${patient.id}`;

describe('a patient', () => {
  it('sees their own record', async () => {
    const { body } = await h.get(patientPath(h.people.patientA), patientA).expect(200);
    expect(body).toEqual({
      id: h.people.patientA.id,
      displayName: 'Test Patient A',
      timezone: 'Asia/Kolkata',
      account: 'active',
    });
  });

  it('gets the same answer for another patient as for one that does not exist', async () => {
    const other = await h.get(patientPath(h.people.patientB), patientA).expect(404);
    const missing = await h.get(`/patients/${randomUUID()}`, patientA).expect(404);
    const { requestId: _a, ...otherError } = other.body.error;
    const { requestId: _b, ...missingError } = missing.body.error;
    expect(otherError).toEqual(missingError);
  });

  it('cannot list patients or clinicians', async () => {
    await h.get('/patients', patientA).expect(403);
    await h.get('/clinicians', patientA).expect(403);
  });
});

describe('a clinician', () => {
  it('lists only the patients assigned to them', async () => {
    const { body } = await h.get('/patients', clinicianA).expect(200);
    expect(body.items.map((patient: { id: string }) => patient.id).sort()).toEqual(
      [h.people.patientA.id, h.people.patientNotActivated.id].sort(),
    );
  });

  it('pages through the list without repeating or losing anyone', async () => {
    const first = await h.get('/patients?limit=1', clinicianA).expect(200);
    const second = await h.get(`/patients?limit=1&cursor=${first.body.nextCursor}`, clinicianA).expect(200);
    expect(second.body.nextCursor).toBeNull();
    expect(new Set([first.body.items[0].id, second.body.items[0].id]).size).toBe(2);
  });

  it("does not leak another clinician's patient through the page cursor", async () => {
    const { body } = await h.get(`/patients?cursor=${h.people.patientB.id}`, clinicianA).expect(200);
    const ids = body.items.map((patient: { id: string }) => patient.id);
    expect(ids).not.toContain(h.people.patientB.id);
  });

  it("cannot open another clinician's patient, and the attempt is audited", async () => {
    await h.get(patientPath(h.people.patientB), clinicianA).expect(404);
    const denied = await h.prisma.auditLog.findFirst({
      where: { action: 'patient.access_denied', targetId: h.people.patientB.id },
      orderBy: { id: 'desc' },
    });
    expect(denied?.actorUserId).toBe(h.people.clinicianA.userId);
  });

  it('loses access as soon as the assignment ends', async () => {
    await h.get(patientPath(h.people.patientNotActivated), clinicianA).expect(200);
    await h.prisma.patientAssignment.updateMany({
      where: { patientId: h.people.patientNotActivated.id },
      data: { endedAt: new Date() },
    });
    await h.get(patientPath(h.people.patientNotActivated), clinicianA).expect(404);
  });
});

describe('an administrator', () => {
  it('manages clinicians but has no access to patient records', async () => {
    const { body } = await h.get('/clinicians', admin).expect(200);
    expect(body.items).toHaveLength(2);
    await h.get('/patients', admin).expect(403);
    await h.get(patientPath(h.people.patientA), admin).expect(403);
  });
});
