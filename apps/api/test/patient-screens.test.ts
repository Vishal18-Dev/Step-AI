import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { weekDays } from '../src/programs/schedule.js';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { assertWordingAllowed, WORDING, wordingFor } from '../src/wording/wording.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

let h: Harness;
let clinicianA: string;
let clinicianB: string;
let otherPatient: string;
let patient: { id: string; token: string };

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
const daysFromToday = (days: number) =>
  new Date(Date.parse(today()) + days * 86_400_000).toISOString().slice(0, 10);
const now = () => new Date().toISOString();

beforeAll(async () => {
  h = await startHarness();
  clinicianA = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  clinicianB = await h.signInWithTwoFactor(SYNTHETIC.clinicianB.email);
  otherPatient = await h.signIn(SYNTHETIC.patientB.email);
});
afterAll(() => h?.stop());

beforeEach(async () => {
  const created = await h
    .post('/patients', { displayName: 'Test Patient New', timezone: 'Asia/Kolkata' }, clinicianA)
    .expect(200);
  const id = created.body.id as string;
  const invitation = await h.post(`/patients/${id}/invitation`, {}, clinicianA).expect(200);
  const email = `${randomUUID()}@step-ai.example`;
  await h
    .post('/invitations/activate', { code: invitation.body.code, email, password: PASSWORD })
    .expect(200);
  patient = { id, token: await h.signIn(email) };
});

const planned = (kind: 'session' | 'snack', timesPerDay: number) => ({
  name: `Test ${kind}`,
  kind,
  timesPerDay,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  fromWeek: 1,
  toWeek: 12,
  exercises: [
    {
      exerciseVersionId: h.people.placeholderVersionId,
      sets: null,
      repetitions: 1,
      durationSeconds: null,
      restSeconds: null,
      intensity: null,
    },
  ],
});
const publish = (sessions: object[], startsOn = today(), replacesVersionId: string | null = null) =>
  h.post(
    `/patients/${patient.id}/program/versions`,
    { replacesVersionId, name: 'Test program', startsOn, weeks: 12, sessions },
    clinicianA,
  );

const getToday = async () =>
  (await h.get(`/patients/${patient.id}/today`, patient.token).expect(200)).body as {
    sessions: {
      occurrence: number;
      prescribed: { id: string; kind: string; exercises: { id: string }[] };
      performed: { id: string } | null;
    }[];
  };

const start = (prescribedSessionId: string, occurrence: number, id = randomUUID()) =>
  h.post(
    `/patients/${patient.id}/sessions`,
    { id, prescribedSessionId, scheduledOn: today(), occurrence, startedAt: now() },
    patient.token,
  );

async function finish(kind: string, feedback: object) {
  const item = (await getToday()).sessions.find(
    ({ prescribed, performed }) => prescribed.kind === kind && !performed,
  )!;
  const { body } = await start(item.prescribed.id, item.occurrence).expect(200);
  const path = `/patients/${patient.id}/sessions/${body.id}`;
  await h
    .post(
      `${path}/records`,
      {
        id: randomUUID(),
        prescribedExerciseId: item.prescribed.exercises[0]?.id,
        result: 'done',
        recordedAt: now(),
      },
      patient.token,
    )
    .expect(200);
  return h.post(`${path}/submit`, { submittedAt: now(), ...feedback }, patient.token);
}

describe('exercise snacks', () => {
  it('are done several times a day, each once, and reported apart from sessions', async () => {
    await publish([planned('session', 1), planned('snack', 3)]).expect(200);
    const { sessions } = await getToday();
    expect(sessions.map(({ prescribed, occurrence }) => [prescribed.kind, occurrence])).toEqual([
      ['session', 1],
      ['snack', 1],
      ['snack', 2],
      ['snack', 3],
    ]);

    const snack = sessions[1]!.prescribed.id;
    await start(snack, 2).expect(200);
    expect((await start(snack, 2).expect(409)).body.error.code).toBe('SESSION_ALREADY_STARTED');
    expect((await start(snack, 4).expect(409)).body.error.code).toBe('NOT_PLANNED');
    expect((await start(sessions[0]!.prescribed.id, 2).expect(409)).body.error.code).toBe('NOT_PLANNED');
    await start(snack, 1).expect(200);

    const after = (await getToday()).sessions;
    expect(after).toHaveLength(4);
    expect(after.filter(({ performed }) => performed)).toHaveLength(2);
  });

  it('are the only thing that can be planned more than once a day', async () => {
    await publish([planned('session', 2)]).expect(400);
  });
});

describe('session feedback', () => {
  it('reaches the clinician with the session and is then locked', async () => {
    await publish([planned('session', 1)]).expect(200);
    const { body } = await finish('session', { difficulty: 'hard', comment: ' Knees tired ' });
    expect(body).toMatchObject({ status: 'completed', difficulty: 'hard', comment: 'Knees tired' });

    const list = await h.get(`/patients/${patient.id}/sessions`, clinicianA).expect(200);
    expect(list.body.items[0]).toMatchObject({ difficulty: 'hard', comment: 'Knees tired' });
    await expect(
      h.prisma.exerciseSession.update({ where: { id: body.id }, data: { difficulty: 'easy' } }),
    ).rejects.toThrow('locked');
  });
});

describe('progress', () => {
  const progress = async (token: string, weekOf = '') =>
    (await h.get(`/patients/${patient.id}/progress${weekOf && `?weekOf=${weekOf}`}`, token).expect(200))
      .body as {
      days: { date: string; items: { kind: string; status: string | null }[] }[];
    };

  it('shows a Monday to Sunday week with what was planned and what was done', async () => {
    await publish([planned('session', 1), planned('snack', 2)]).expect(200);
    await finish('snack', { difficulty: null, comment: null });

    const { days } = await progress(patient.token);
    expect(days.map(({ date }) => date)).toEqual(weekDays(today()));
    const items = days.find(({ date }) => date === today())!.items;
    expect(items.filter(({ kind }) => kind === 'snack').map(({ status }) => status)).toEqual([
      'completed',
      'planned',
    ]);
    // Nothing was planned before the program began.
    expect(days.filter(({ date }) => date < today()).flatMap((day) => day.items)).toEqual([]);
    expect(await progress(clinicianA)).toEqual({ today: today(), days });
  });

  it('does not rewrite earlier days when the program changes', async () => {
    await publish([planned('session', 1)], daysFromToday(-14)).expect(200);
    // As if it had been published two weeks ago.
    await h.prisma.programAssignment.updateMany({
      where: { patientId: patient.id },
      data: { assignedAt: new Date(Date.now() - 14 * 86_400_000) },
    });
    await h.prisma.user.updateMany({
      where: { patientProfile: { id: patient.id } },
      data: { createdAt: new Date(Date.now() - 14 * 86_400_000) },
    });
    const { body } = await h.get(`/patients/${patient.id}/program`, clinicianA).expect(200);
    await publish([planned('snack', 1)], daysFromToday(-14), body.program.versionId).expect(200);

    const { days } = await progress(patient.token, daysFromToday(-7));
    expect(days.map((day) => day.items.map(({ kind }) => kind))).toEqual(Array(7).fill(['session']));
  });

  it('is hidden from everyone else', async () => {
    await h.get(`/patients/${patient.id}/progress`, clinicianB).expect(404);
    await h.get(`/patients/${patient.id}/progress`, otherPatient).expect(404);
    await h.get(`/patients/${patient.id}/progress?weekOf=soon`, patient.token).expect(400);
  });
});

describe('discomfort reports', () => {
  const path = () => `/patients/${patient.id}/discomfort-reports`;
  const report = (overrides: object = {}) => ({
    id: randomUUID(),
    sessionId: null,
    optionIds: [WORDING.discomfort.options[0]!.id],
    comment: null,
    reportedAt: now(),
    ...overrides,
  });

  it('reach the clinician once, in the words the patient saw', async () => {
    const body = report({ comment: 'Left foot' });
    await h.post(path(), body, patient.token).expect(200);
    await h.post(path(), body, patient.token).expect(200);
    const { items } = (await h.get(path(), clinicianA).expect(200)).body;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      options: [WORDING.discomfort.options[0]!.label],
      comment: 'Left foot',
    });
  });

  it('need a choice or a comment, and known choices', async () => {
    await h.post(path(), report({ optionIds: [] }), patient.token).expect(400);
    await h.post(path(), report({ optionIds: ['not-a-choice'] }), patient.token).expect(409);
  });

  it('cannot be made or read by someone else, or point at another patient’s session', async () => {
    await h.post(path(), report(), clinicianA).expect(403);
    await h.post(path(), report(), otherPatient).expect(404);
    await h.get(path(), clinicianB).expect(404);
    await h.post(path(), report({ sessionId: randomUUID() }), patient.token).expect(404);

    const body = report();
    await h.post(path(), body, patient.token).expect(200);
    const own = `/patients/${h.people.patientB.id}/discomfort-reports`;
    await h.post(own, body, otherPatient).expect(409);
  });

  it('are never edited', async () => {
    const body = report();
    await h.post(path(), body, patient.token).expect(200);
    await expect(
      h.prisma.discomfortReport.update({ where: { id: body.id }, data: { comment: 'x' } }),
    ).rejects.toThrow();
  });
});

describe('the privacy notice', () => {
  const accept = (version: string, token = patient.token) =>
    h.post(`/patients/${patient.id}/onboarding/privacy`, { version, acceptedAt: now() }, token);

  it('is accepted once per version, with the time', async () => {
    const before = await h.get(`/patients/${patient.id}/onboarding`, patient.token).expect(200);
    expect(before.body).toMatchObject({ privacyAccepted: false, clinicians: ['Test Clinician A'] });

    expect((await accept('older').expect(409)).body.error.code).toBe('PRIVACY_NOTICE_CHANGED');
    await accept(WORDING.privacy.version).expect(200);
    expect((await accept(WORDING.privacy.version).expect(200)).body.privacyAccepted).toBe(true);
    const saved = await h.prisma.privacyAcceptance.findMany({ where: { patientId: patient.id } });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ version: WORDING.privacy.version });
  });

  it('cannot be accepted for someone else', async () => {
    await accept(WORDING.privacy.version, clinicianA).expect(403);
    await accept(WORDING.privacy.version, otherPatient).expect(404);
  });
});

it('names the privacy contact from the settings, and leaves a marked gap without one', async () => {
  await h.get('/wording').expect(401);
  const { body } = await h.get('/wording', patient.token).expect(200);
  expect(body).toEqual(wordingFor('Test Contact, 00000 00000'));
  expect(JSON.stringify(body)).toContain('contact Test Contact, 00000 00000.');
  expect(JSON.stringify(body)).not.toContain('contact [');
  expect(JSON.stringify(wordingFor(''))).toContain('[name and phone number of the contact person]');
});

it('refuses to start with unreviewed wording or no privacy contact, unless that is allowed', () => {
  expect(() => assertWordingAllowed(true, '')).not.toThrow();
  expect(() => assertWordingAllowed(false, '')).toThrow('PRIVACY_CONTACT');
  if (!WORDING.isReviewed) expect(() => assertWordingAllowed(false, 'Someone')).toThrow('not been reviewed');
});
