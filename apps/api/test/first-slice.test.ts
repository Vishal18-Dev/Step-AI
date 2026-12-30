import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashCode } from '../src/invitations/invitation-code.js';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { type Harness, PASSWORD, startHarness, testEnv } from './support/harness.js';

let h: Harness;
let clinicianA: string;
let clinicianB: string;
let patientB: string;

beforeAll(async () => {
  h = await startHarness();
  clinicianA = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  clinicianB = await h.signInWithTwoFactor(SYNTHETIC.clinicianB.email);
  patientB = await h.signIn(SYNTHETIC.patientB.email);
});
afterAll(() => h?.stop());

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
const daysFromToday = (days: number) =>
  new Date(Date.parse(today()) + days * 86_400_000).toISOString().slice(0, 10);

const everyDay = [1, 2, 3, 4, 5, 6, 7];
const noDosage = { sets: null, repetitions: null, durationSeconds: null, restSeconds: null, intensity: null };

function program(exercises = 2, overrides: object = {}) {
  return {
    replacesVersionId: null as string | null,
    name: 'Test program',
    startsOn: today(),
    weeks: 12,
    sessions: [
      {
        name: 'Test session',
        kind: 'session',
        timesPerDay: 1,
        weekdays: everyDay,
        fromWeek: 1,
        toWeek: 12,
        exercises: Array.from({ length: exercises }, (_, index) => ({
          exerciseVersionId: h.people.placeholderVersionId,
          ...noDosage,
          repetitions: index + 1,
        })),
      },
    ],
    ...overrides,
  };
}

async function newPatient(displayName = 'Test Patient New') {
  const { body } = await h
    .post('/patients', { displayName, timezone: 'Asia/Kolkata' }, clinicianA)
    .expect(200);
  return body.id as string;
}
async function invite(patientId: string) {
  const { body } = await h.post(`/patients/${patientId}/invitation`, {}, clinicianA).expect(200);
  return body.code as string;
}
const activate = (code: string, email: string) =>
  h.post('/invitations/activate', { code, email, password: PASSWORD });

/** A patient with an account and a published program. */
async function activePatient(body = program()) {
  const id = await newPatient();
  const email = `${randomUUID()}@step-ai.example`;
  await activate(await invite(id), email).expect(200);
  await h.post(`/patients/${id}/program/versions`, body, clinicianA).expect(200);
  return { id, token: await h.signIn(email) };
}

async function startToday(patient: { id: string; token: string }) {
  const { body } = await h.get(`/patients/${patient.id}/today`, patient.token).expect(200);
  const { prescribed } = body.sessions[0];
  const input = {
    id: randomUUID(),
    prescribedSessionId: prescribed.id as string,
    scheduledOn: body.date as string,
    startedAt: new Date().toISOString(),
  };
  await h.post(`/patients/${patient.id}/sessions`, input, patient.token).expect(200);
  const exerciseIds = prescribed.exercises.map((exercise: { id: string }) => exercise.id) as string[];
  const path = `/patients/${patient.id}/sessions/${input.id}`;
  const answer = (index: number, result: string, id = randomUUID()) =>
    h.post(
      `${path}/records`,
      { id, prescribedExerciseId: exerciseIds[index], result, recordedAt: new Date().toISOString() },
      patient.token,
    );
  const submit = (feedback: object = { difficulty: null, comment: null }) =>
    h.post(`${path}/submit`, { submittedAt: new Date().toISOString(), ...feedback }, patient.token);
  return { input, path, answer, submit };
}

describe('the whole path', () => {
  it('goes from a new patient to a session their clinician can see', async () => {
    const patient = await activePatient(program(1));
    const session = await startToday(patient);
    await session.answer(0, 'done').expect(200);
    await session.submit().expect(200);

    const { body } = await h.get(`/patients/${patient.id}/sessions`, clinicianA).expect(200);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      name: 'Test session',
      programVersionNumber: 1,
      scheduledOn: today(),
      status: 'completed',
      exercises: [{ name: 'Placeholder exercise', result: 'done' }],
    });
  });
});

describe('invitations', () => {
  const rejected = async (code: string) => {
    const { body } = await activate(code, `${randomUUID()}@step-ai.example`).expect(409);
    expect(body.error.code).toBe('INVITATION_INVALID');
  };

  it('work once', async () => {
    const code = await invite(await newPatient());
    await activate(code, `${randomUUID()}@step-ai.example`).expect(200);
    await rejected(code);
  });

  it('work once even when two people send the code together', async () => {
    const code = await invite(await newPatient());
    const replies = await Promise.all([1, 2, 3].map(() => activate(code, `${randomUUID()}@step-ai.example`)));
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409, 409]);
  });

  it('stop working after they expire, are replaced, or were never real', async () => {
    const patientId = await newPatient();
    const replaced = await invite(patientId);
    const expired = await invite(patientId);
    await rejected(replaced);
    await h.prisma.invitation.updateMany({
      where: { patientId, revokedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await rejected(expired);
    await rejected('AAAAA-AAAAA');
    const { body } = await h.get(`/patients/${patientId}`, clinicianA).expect(200);
    expect(body.account).toBe('invitation_expired');
  });

  it('forgive how a person types the code', () => {
    const { BETTER_AUTH_SECRET: secret } = testEnv('unused');
    expect(hashCode('invitation', ' 0ab1c 23def', secret)).toBe(
      hashCode('invitation', 'OABIC-23DEF', secret),
    );
  });

  it('do not use up the code when the email already has an account', async () => {
    const code = await invite(await newPatient());
    const { body } = await activate(code, SYNTHETIC.patientA.email.toUpperCase()).expect(409);
    expect(body.error.code).toBe('EMAIL_IN_USE');
    await activate(code, `${randomUUID()}@step-ai.example`).expect(200);
  });

  it('cannot be made for a patient who has an account, or by another clinician', async () => {
    await h.post(`/patients/${h.people.patientA.id}/invitation`, {}, clinicianA).expect(409);
    await h.post(`/patients/${await newPatient()}/invitation`, {}, clinicianB).expect(404);
  });
});

describe('programs', () => {
  it('cannot be published by a patient, or for another clinician’s patient', async () => {
    const path = `/patients/${h.people.patientB.id}/program/versions`;
    await h.post(path, program(), patientB).expect(403);
    await h.post(path, program(), clinicianA).expect(404);
  });

  it('refuse exercises that are not approved', async () => {
    const draft = await h.prisma.exercise.create({
      data: {
        versions: { create: { versionNumber: 1, name: 'Draft', instructions: 'x', isPlaceholder: true } },
      },
      include: { versions: true },
    });
    const body = program(1);
    Object.assign(body.sessions[0]?.exercises[0] ?? {}, { exerciseVersionId: draft.versions[0]?.id });
    const reply = await h.post(`/patients/${await newPatient()}/program/versions`, body, clinicianA);
    expect(reply.body.error.code).toBe('EXERCISE_NOT_APPROVED');
  });

  it('need repetitions or a duration, and sessions inside the program', async () => {
    const patientId = await newPatient();
    const empty = program(1);
    Object.assign(empty.sessions[0]?.exercises[0] ?? {}, { repetitions: null });
    await h.post(`/patients/${patientId}/program/versions`, empty, clinicianA).expect(400);
    await h.post(`/patients/${patientId}/program/versions`, program(1, { weeks: 4 }), clinicianA).expect(400);
  });

  it('are locked in the database once published', async () => {
    const { id } = await activePatient();
    const { programVersion: version } = await h.prisma.programAssignment.findFirstOrThrow({
      where: { patientId: id },
      include: { programVersion: { include: { sessions: { include: { exercises: true } } } } },
    });
    const session = version.sessions[0]!;
    const exercise = session.exercises[0]!;
    const { prisma } = h;
    const { id: _id, ...copy } = exercise;
    await expect(
      prisma.programVersion.update({ where: { id: version.id }, data: { name: 'x' } }),
    ).rejects.toThrow('locked');
    await expect(
      prisma.prescribedSession.update({ where: { id: session.id }, data: { name: 'x' } }),
    ).rejects.toThrow('locked');
    await expect(
      prisma.prescribedExercise.update({ where: { id: exercise.id }, data: { sets: 9 } }),
    ).rejects.toThrow('locked');
    await expect(prisma.prescribedExercise.create({ data: { ...copy, position: 99 } })).rejects.toThrow(
      'locked',
    );
    await expect(
      prisma.exerciseVersion.update({
        where: { id: h.people.placeholderVersionId },
        data: { instructions: 'x' },
      }),
    ).rejects.toThrow('locked');
  });

  it('keep every version in the history', async () => {
    const { id, token } = await activePatient(program(1));
    const versions = `/patients/${id}/program/versions`;
    const { body: first } = await h.get(`/patients/${id}/program`, clinicianA).expect(200);
    const revised = program(2, { name: 'Revised', replacesVersionId: first.program.versionId });
    await h.post(versions, revised, clinicianA).expect(200);

    const { body } = await h.get(versions, clinicianA).expect(200);
    expect(body.items).toMatchObject([
      { versionNumber: 2, name: 'Revised', current: true, publishedBy: 'Test Clinician A' },
      { versionNumber: 1, name: 'Test program', current: false },
    ]);
    const old = `${versions}/${first.program.versionId}`;
    expect((await h.get(old, clinicianA).expect(200)).body).toEqual(first.program);

    await h.get(versions, token).expect(403);
    await h.get(versions, clinicianB).expect(404);
    await h.get(old, clinicianB).expect(404);
    // A version cannot be read through another patient's address.
    const elsewhere = `/patients/${h.people.patientB.id}/program/versions/${first.program.versionId}`;
    await h.get(elsewhere, clinicianB).expect(404);
  });

  it('are not replaced by a clinician who has not seen the latest version', async () => {
    const { id } = await activePatient(program(1));
    const { body } = await h.post(`/patients/${id}/program/versions`, program(2), clinicianA).expect(409);
    expect(body.error.code).toBe('PROGRAM_CHANGED');

    const current = await h.get(`/patients/${id}/program`, clinicianA).expect(200);
    const { versionId: replacesVersionId } = current.body.program;
    const replies = await Promise.all(
      [2, 3].map((count) =>
        h.post(`/patients/${id}/program/versions`, program(count, { replacesVersionId }), clinicianA),
      ),
    );
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409]);
  });

  it('keep a session on the version it was started with', async () => {
    const patient = await activePatient(program(2));
    const session = await startToday(patient);
    await session.answer(0, 'done').expect(200);

    const current = await h.get(`/patients/${patient.id}/program`, clinicianA).expect(200);
    const revised = program(5, { replacesVersionId: current.body.program.versionId });
    await h.post(`/patients/${patient.id}/program/versions`, revised, clinicianA).expect(200);

    const { body } = await h.get(`/patients/${patient.id}/today`, patient.token).expect(200);
    expect(body.sessions).toHaveLength(1);
    expect(body.sessions[0].performed.programVersionNumber).toBe(1);
    await session.answer(1, 'done').expect(200);
    await session.submit().expect(200);
    const history = await h.get(`/patients/${patient.id}/sessions`, clinicianA).expect(200);
    expect(history.body.items[0]).toMatchObject({ programVersionNumber: 1, status: 'completed' });
    expect(history.body.items[0].exercises).toHaveLength(2);
  });
});

describe('sessions', () => {
  let patient: { id: string; token: string };
  beforeEach(async () => {
    patient = await activePatient(program(2));
  });

  it.each([
    [['done', 'done'], 'completed'],
    [['done', 'skipped'], 'partially_completed'],
    [['partly_done', 'partly_done'], 'partially_completed'],
    [['partly_done', 'skipped'], 'partially_completed'],
    [['skipped', 'skipped'], 'skipped'],
  ])('with answers %j count as %s', async (answers, status) => {
    const session = await startToday(patient);
    for (const [index, result] of answers.entries()) await session.answer(index, result).expect(200);
    const { body } = await session.submit().expect(200);
    expect(body.status).toBe(status);
  });

  it('are not finished until every exercise is answered and the patient submits', async () => {
    const session = await startToday(patient);
    await session.answer(0, 'done').expect(200);
    const early = await session.submit().expect(409);
    expect(early.body.error.code).toBe('EXERCISES_NOT_RECORDED');
    const { body } = await session.answer(1, 'done').expect(200);
    expect(body).toMatchObject({ status: 'in_progress', submittedAt: null });
  });

  it('are not duplicated when the phone repeats itself', async () => {
    const session = await startToday(patient);
    const start = () => h.post(`/patients/${patient.id}/sessions`, session.input, patient.token);
    const replies = await Promise.all([start(), start(), start()]);
    expect(replies.map((reply) => reply.status)).toEqual([200, 200, 200]);

    const recordId = randomUUID();
    await session.answer(0, 'done', recordId).expect(200);
    await session.answer(0, 'done', recordId).expect(200);
    await session.answer(0, 'skipped', recordId).expect(409);
    await session.answer(1, 'done').expect(200);
    await session.submit().expect(200);
    await session.submit().expect(200);

    expect(await h.prisma.exerciseSession.count({ where: { patientId: patient.id } })).toBe(1);
    expect(await h.prisma.exerciseRecord.count({ where: { sessionId: session.input.id } })).toBe(2);
  });

  it('cannot be started twice for one day from two phones', async () => {
    const { input } = await startToday(patient);
    const { body } = await h
      .post(`/patients/${patient.id}/sessions`, { ...input, id: randomUUID() }, patient.token)
      .expect(409);
    expect(body.error.code).toBe('SESSION_ALREADY_STARTED');
  });

  it('use the last answer, keep the earlier one, and lock on submit', async () => {
    const session = await startToday(patient);
    await session.answer(0, 'skipped').expect(200);
    await session.answer(0, 'done').expect(200);
    await session.answer(1, 'done').expect(200);
    expect((await session.submit().expect(200)).body.status).toBe('completed');
    expect(await h.prisma.exerciseRecord.count({ where: { sessionId: session.input.id } })).toBe(3);

    await session.answer(0, 'skipped').expect(409);
    await expect(
      h.prisma.exerciseSession.update({ where: { id: session.input.id }, data: { status: 'skipped' } }),
    ).rejects.toThrow('locked');
  });

  it('cannot be recorded by a clinician or reached by another patient', async () => {
    const session = await startToday(patient);
    const record = {
      id: randomUUID(),
      prescribedExerciseId: randomUUID(),
      result: 'done',
      recordedAt: new Date().toISOString(),
    };
    await h.post(`${session.path}/records`, record, clinicianA).expect(403);
    await h.post(`${session.path}/records`, record, patientB).expect(404);
    // Reaching into someone else's session through one's own address does not work either.
    const own = `/patients/${h.people.patientB.id}/sessions/${session.input.id}`;
    await h.post(`${own}/records`, record, patientB).expect(404);
    await h.get(`/patients/${patient.id}/sessions`, clinicianB).expect(404);
    await h.get(`/patients/${patient.id}/today`, patientB).expect(404);
  });

  it('are refused on days that are not planned or have not come yet', async () => {
    const { input } = await startToday(patient);
    for (const scheduledOn of [daysFromToday(-1), daysFromToday(1), daysFromToday(200)]) {
      const { body } = await h
        .post(`/patients/${patient.id}/sessions`, { ...input, id: randomUUID(), scheduledOn }, patient.token)
        .expect(409);
      expect(body.error.code).toBe('NOT_PLANNED');
    }
  });
});

describe('patient search', () => {
  it('finds part of a name, only among the clinician’s own patients', async () => {
    await newPatient('Test Patient Zebra');
    const names = async (search: string, token: string) => {
      const { body } = await h.get(`/patients?search=${encodeURIComponent(search)}`, token).expect(200);
      return (body.items as { displayName: string }[]).map(({ displayName }) => displayName);
    };
    expect(await names('zEB', clinicianA)).toEqual(['Test Patient Zebra']);
    expect(await names('zeb', clinicianB)).toEqual([]);
    expect(await names('100%', clinicianA)).toEqual([]);
  });
});

describe('requests that use the website cookie', () => {
  it('cannot make changes from another website', async () => {
    const signIn = await h.passwordSignIn(SYNTHETIC.patientA.email).expect(200);
    const cookie = [signIn.headers['set-cookie']].flat().join('; ');
    const start = (origin: string) =>
      h.post(`/patients/${h.people.patientA.id}/sessions`, {}).set('cookie', cookie).set('origin', origin);
    await start('https://evil.example').expect(403);
    // From our own website the request gets through, and is refused only for its empty body.
    await start('http://localhost:3000').expect(400);
  });
});
