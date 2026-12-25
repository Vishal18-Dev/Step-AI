import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, dayInTimezone } from '../src/common/dates.js';
import { isoWeekday, weekDays } from '../src/programs/schedule.js';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { MISSED_AFTER_DAYS, planStatus } from '../src/sessions/session-status.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

const DAY_MS = 86_400_000;
const TIMEZONE = 'Asia/Kolkata';
const today = () => dayInTimezone(new Date(), TIMEZONE);

let h: Harness;
let clinicianA: string;
let clinicianB: string;
let otherPatient: string;
let patient: { id: string; token: string; name: string };

beforeAll(async () => {
  h = await startHarness();
  clinicianA = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  clinicianB = await h.signInWithTwoFactor(SYNTHETIC.clinicianB.email);
  otherPatient = await h.signIn(SYNTHETIC.patientB.email);
});
afterAll(() => h?.stop());

/** A patient who has had a daily session and two daily snacks since three days ago. */
beforeEach(async () => {
  const name = `Test Patient ${randomUUID().slice(0, 8)}`;
  const created = await h
    .post('/patients', { displayName: name, timezone: TIMEZONE }, clinicianA)
    .expect(200);
  const id = created.body.id as string;
  const invitation = await h.post(`/patients/${id}/invitation`, {}, clinicianA).expect(200);
  const email = `${randomUUID()}@step-ai.example`;
  await h
    .post('/invitations/activate', { code: invitation.body.code, email, password: PASSWORD })
    .expect(200);
  const planned = (kind: 'session' | 'snack', timesPerDay: number) => ({
    name: `Test ${kind}`,
    kind,
    timesPerDay,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    fromWeek: 1,
    toWeek: 4,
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
  await h
    .post(
      `/patients/${id}/program/versions`,
      {
        replacesVersionId: null,
        name: 'Test program',
        startsOn: addDays(today(), -10),
        weeks: 4,
        sessions: [planned('session', 1), planned('snack', 2)],
      },
      clinicianA,
    )
    .expect(200);
  // As if the program had been published long ago, and the account made three days ago.
  await h.prisma.programAssignment.updateMany({
    where: { patientId: id },
    data: { assignedAt: new Date(Date.now() - 10 * DAY_MS) },
  });
  await h.prisma.user.updateMany({
    where: { patientProfile: { id } },
    data: { createdAt: new Date(Date.now() - 3 * DAY_MS) },
  });
  patient = { id, name, token: await h.signIn(email) };
});

interface Day {
  sessions: {
    prescribed: { id: string; kind: string; exercises: { id: string }[] };
    performed: { id: string } | null;
  }[];
}
async function record(day: string, result: string | null) {
  const { body } = await h.get(`/patients/${patient.id}/days/${day}`, patient.token).expect(200);
  const { prescribed } = (body as Day).sessions.find((item) => item.prescribed.kind === 'session')!;
  const now = new Date().toISOString();
  const started = await h
    .post(
      `/patients/${patient.id}/sessions`,
      { id: randomUUID(), prescribedSessionId: prescribed.id, scheduledOn: day, startedAt: now },
      patient.token,
    )
    .expect(200);
  if (!result) return;
  const path = `/patients/${patient.id}/sessions/${started.body.id}`;
  await h
    .post(
      `${path}/records`,
      { id: randomUUID(), prescribedExerciseId: prescribed.exercises[0]?.id, result, recordedAt: now },
      patient.token,
    )
    .expect(200);
  await h
    .post(`${path}/submit`, { submittedAt: now, difficulty: null, comment: null }, patient.token)
    .expect(200);
}
const overview = async (token = clinicianA) => {
  const { body } = await h
    .get(`/patient-overview?search=${encodeURIComponent(patient.name)}`, token)
    .expect(200);
  return (body as { items: { lastSevenDays: object; unreviewedReports: number }[] }).items[0];
};

describe('missed', () => {
  it('begins when the day has ended, and gives way to anything recorded', () => {
    const missedFrom = addDays('2026-01-05', MISSED_AFTER_DAYS + 1);
    expect(planStatus(null, '2026-01-05', '2026-01-05')).toBe('planned');
    expect(planStatus(null, '2026-01-05', addDays(missedFrom, -1))).toBe('planned');
    expect(planStatus(null, '2026-01-05', missedFrom)).toBe('missed');
    expect(planStatus('skipped', '2026-01-05', missedFrom)).toBe('skipped');
    expect(planStatus('in_progress', '2026-01-05', missedFrom)).toBe('in_progress');
  });

  it('is counted apart from skipped, and not before the patient had an account', async () => {
    await record(addDays(today(), -3), 'skipped');
    await record(addDays(today(), -2), null);
    expect((await overview())?.lastSevenDays).toEqual({
      due: 3,
      completed: 0,
      partially_completed: 0,
      skipped: 1,
      in_progress: 1,
      missed: 1,
    });
  });

  it('turns into completed when the patient records the session late', async () => {
    const yesterday = addDays(today(), -1);
    expect((await overview())?.lastSevenDays).toMatchObject({ due: 3, missed: 3 });
    await record(yesterday, 'done');
    expect((await overview())?.lastSevenDays).toMatchObject({ due: 3, missed: 2, completed: 1 });
  });
});

describe('the weekly view', () => {
  it('adds up to what the days show, with snacks apart', async () => {
    await record(addDays(today(), -1), 'done');
    const { body } = await h.get(`/patients/${patient.id}/adherence`, clinicianA).expect(200);
    const weeks = body.weeks as {
      startsOn: string;
      session: Record<string, number>;
      snack: Record<string, number>;
    }[];
    expect(weeks[0]?.startsOn).toBe(weekDays(today())[0]);
    // Three days reach into last week only early in this one.
    expect(weeks).toHaveLength(isoWeekday(today()) > 3 ? 1 : 2);
    const sum = (kind: 'session' | 'snack', field: string) =>
      weeks.reduce((total, week) => total + (week[kind][field] ?? 0), 0);
    expect([sum('session', 'due'), sum('session', 'completed'), sum('session', 'missed')]).toEqual([3, 1, 2]);
    expect([sum('snack', 'due'), sum('snack', 'missed')]).toEqual([6, 6]);

    const yesterday = await h
      .get(`/patients/${patient.id}/progress?weekOf=${addDays(today(), -1)}`, clinicianA)
      .expect(200);
    const day = yesterday.body.days.find(({ date }: { date: string }) => date === addDays(today(), -1));
    expect(day.items.map(({ status }: { status: string }) => status).sort()).toEqual([
      'completed',
      'missed',
      'missed',
    ]);
  });
});

describe('discomfort reports', () => {
  it('wait for review until a clinician says they have read them', async () => {
    const path = `/patients/${patient.id}/discomfort-reports`;
    const id = randomUUID();
    const report = { id, sessionId: null, optionIds: [], comment: 'x', reportedAt: new Date().toISOString() };
    await h.post(path, report, patient.token).expect(200);
    expect((await overview())?.unreviewedReports).toBe(1);

    await h.post(`${path}/${id}/review`, {}, patient.token).expect(403);
    await h.post(`${path}/${id}/review`, {}, clinicianB).expect(404);
    await h.post(`${path}/${randomUUID()}/review`, {}, clinicianA).expect(404);
    const first = await h.post(`${path}/${id}/review`, {}, clinicianA).expect(200);
    expect(first.body.review.by).toBe('Test Clinician A');
    const again = await h.post(`${path}/${id}/review`, {}, clinicianA).expect(200);
    expect(again.body).toEqual(first.body);
    expect((await overview())?.unreviewedReports).toBe(0);
  });
});

it('shows adherence only to the patient’s own clinician', async () => {
  await h.get(`/patients/${patient.id}/adherence`, clinicianB).expect(404);
  await h.get(`/patients/${patient.id}/adherence`, patient.token).expect(403);
  await h.get('/patient-overview', patient.token).expect(403);
  expect(await overview(clinicianB)).toBeUndefined();
  await h.get(`/patients/${patient.id}/days/${today()}`, otherPatient).expect(404);
});

it('gives the patient’s phone the next two weeks, the same as asking day by day', async () => {
  const path = `/patients/${patient.id}`;
  await record(today(), 'done');
  const { body } = await h.get(`${path}/upcoming`, patient.token).expect(200);
  const days = body.days as { date: string; program: { week: number } }[];
  expect(days.map(({ date }) => date)).toEqual(
    Array.from({ length: 14 }, (_, index) => addDays(today(), index)),
  );
  // The program began ten days ago, so its third week starts in four.
  expect(days.map(({ program }) => program.week)).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4]);
  for (const day of [days[0]!, days[5]!]) {
    expect((await h.get(`${path}/days/${day.date}`, patient.token).expect(200)).body).toEqual(day);
  }
  await h.get(`${path}/upcoming`, otherPatient).expect(404);
  await h.get(`${path}/upcoming`, clinicianA).expect(403);
});
