import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDemoSupport, createDemoData } from '../src/seed/demo-data.js';
import { DEMO_PATIENTS, DEMO_STAFF } from '../src/seed/demo-people.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

let h: Harness;
let physio: string;
let lead: string;
const paths = new Map<string, string>();
const pathOf = (name: string) => paths.get(name) ?? '';
beforeAll(async () => {
  h = await startHarness();
  await createDemoData(h.prisma, PASSWORD);
  physio = await h.signInWithTwoFactor(DEMO_STAFF.physiotherapist.email);
  lead = await h.signInWithTwoFactor(DEMO_STAFF.lead.email);
  for (const { id, displayName } of await h.prisma.patientProfile.findMany()) {
    paths.set(displayName, `/patients/${id}`);
  }
});
afterAll(() => h?.stop());

const JOSEPH = "Joseph D'Souza";
interface Entry {
  displayName: string;
  reports: object[];
  missedInARow: number;
  questionsWaiting: number;
  days: { state: string }[];
}
const todayList = async (): Promise<Entry[]> =>
  ((await h.get('/today-list', physio).expect(200)).body as { items: Entry[] }).items;

describe('who needs me today', () => {
  it('puts discomfort first, then missed sessions, then questions', async () => {
    const items = await todayList();
    const group = (entry: Entry) => (entry.reports.length ? 0 : entry.missedInARow ? 1 : 2);
    const groups = items.map(group);
    expect(groups).toEqual(groups.toSorted());
    expect(items.map(({ displayName }) => displayName)).toEqual(
      expect.arrayContaining(['Fatima Sheikh', 'Lakshmi Iyer', JOSEPH, 'Rajesh Kulkarni']),
    );
    for (const { days } of items) expect(days).toHaveLength(14);
  });

  it('shows only patients in the care of the clinician', async () => {
    expect((await h.get('/today-list', lead).expect(200)).body).toEqual({ items: [], othersCount: 0 });
    await h.post(`${pathOf(JOSEPH)}/follow-ups`, { kind: 'spoke' }, lead).expect(404);
  });

  it('takes a patient off the list after a message, which they see once', async () => {
    const before = (await todayList()).find(({ displayName }) => displayName === JOSEPH);
    expect(before?.missedInARow).toBeGreaterThan(1);
    await h.post(`${pathOf(JOSEPH)}/follow-ups`, { kind: 'message' }, physio).expect(200);
    const after = (await todayList()).find(({ displayName }) => displayName === JOSEPH);
    expect(after?.missedInARow ?? 0).toBe(0);

    const joseph = await h.signIn('joseph@demo.step-ai.example');
    const { body } = await h.get(`${pathOf(JOSEPH)}/inbox`, joseph).expect(200);
    expect(body.checkIn.from).toBe(DEMO_STAFF.physiotherapist.name);
    const seen = await h.post(`${pathOf(JOSEPH)}/inbox/seen`, { what: 'check_in' }, joseph).expect(200);
    expect(seen.body.checkIn).toBeNull();
  });
});

interface Line {
  line: string;
  value: number;
  compare: number | null;
  records: object[];
}

describe('visit summary', () => {
  it('counts only what its records show, and remembers a line marked as wrong', async () => {
    const path = `${pathOf('Meera Nair')}/visit-summary`;
    const { body } = await h.get(`${path}?days=28`, physio).expect(200);
    const line = (name: string) => (body as { lines: Line[] }).lines.find((one) => one.line === name);
    expect(line('done')?.records).toHaveLength(line('done')?.value ?? -1);
    expect(line('done')?.compare).toBeGreaterThanOrEqual(line('done')?.value ?? Infinity);
    expect(line('strength')).toMatchObject({ value: 10, compare: 9 });
    expect(line('discomfort')?.value).toBe(1);
    expect(line('questions')?.value).toBe(1);

    await h.post(`${path}/flags`, { line: 'hard' }, physio).expect(200);
    const { body: again } = await h.get(path, physio).expect(200);
    const flagged = again.lines.filter((one: { isFlagged: boolean }) => one.isFlagged);
    expect(flagged.map((one: { line: string }) => one.line)).toEqual(['hard']);
    await h.get(path, lead).expect(404);
  });
});

describe('strength check', () => {
  const check = () => ({
    id: randomUUID(),
    stands: 11,
    counted: 10,
    measuredAt: new Date().toISOString(),
  });

  it('is recorded once, as the patient confirmed it', async () => {
    const meera = await h.signIn(DEMO_PATIENTS[0].email);
    const path = `${pathOf('Meera Nair')}/strength-checks`;
    const body = check();
    await h.post(path, body, meera).expect(200);
    const { body: list } = await h.post(path, body, meera).expect(200);
    expect(list.items.map(({ stands }: { stands: number }) => stands)).toEqual([9, 10, 11]);
  });

  it('is there only when a clinician switches it on', async () => {
    const fatima = await h.signIn('fatima@demo.step-ai.example');
    const path = `${pathOf('Fatima Sheikh')}/strength-checks`;
    await h.post(path, check(), fatima).expect(409);
    await h.post(`${path}/switch`, { on: true }, fatima).expect(403);
    await h.post(`${path}/switch`, { on: true }, physio).expect(200);
    await h.post(path, check(), fatima).expect(200);
  });
});

describe('outcomes', () => {
  it('keeps the latest for each stage and never changes an earlier row', async () => {
    const path = `${pathOf('Fatima Sheikh')}/outcomes`;
    const record = {
      stage: 'middle',
      measuredOn: '2026-01-05',
      chairStands: 10,
      walkMetres: null,
      hba1c: 7.4,
      healthRating: null,
      medicineChanged: true,
    };
    await h.post(path, record, physio).expect(200);
    const { body } = await h.post(path, { ...record, chairStands: 12 }, physio).expect(200);
    expect(body.records.map(({ stage }: { stage: string }) => stage)).toEqual(['start', 'middle']);
    expect(body.records[1]).toMatchObject({ chairStands: 12, hba1c: 7.4 });
    expect(body.events.map(({ kind }: { kind: string }) => kind)).toContain('medicine_changed');
    await expect(h.prisma.outcomeRecord.updateMany({ data: { chairStands: 1 } })).rejects.toThrow();

    await h.post(path, { ...record, chairStands: null, hba1c: null }, physio).expect(400);
    await h.post(path, { ...record, measuredOn: '2999-01-01' }, physio).expect(409);
    const fatima = await h.signIn('fatima@demo.step-ai.example');
    await h.get(path, fatima).expect(403);
    await h.get(path, lead).expect(404);
  });
});

it('adds the demo questions and measurements only once', async () => {
  const count = async () => [
    await h.prisma.readyAnswer.count(),
    await h.prisma.patientQuestion.count(),
    await h.prisma.outcomeRecord.count(),
    await h.prisma.strengthCheck.count(),
  ];
  const before = await count();
  await addDemoSupport(h.prisma);
  expect(await count()).toEqual(before);
});
