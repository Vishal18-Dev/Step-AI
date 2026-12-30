import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exerciseContentSchema } from '../src/exercises/exercise.schemas.js';
import { addDemoProgress, createDemoData } from '../src/seed/demo-data.js';
import { DEMO_EXERCISES } from '../src/seed/demo-exercises.js';
import { DEMO_PATIENTS, DEMO_STAFF } from '../src/seed/demo-people.js';
import { type Harness, PASSWORD, startHarness } from './support/harness.js';

const DAY_MS = 86_400_000;

let h: Harness;
let physiotherapist: string;
beforeAll(async () => {
  h = await startHarness();
  await createDemoData(h.prisma, PASSWORD);
  physiotherapist = await h.signInWithTwoFactor(DEMO_STAFF.physiotherapist.email);
});
afterAll(() => h?.stop());

describe('demo data', () => {
  it('has exercises the library would accept, each with a source and marked as not reviewed', async () => {
    for (const { source, ...content } of Object.values(DEMO_EXERCISES)) {
      exerciseContentSchema.parse({ ...content, mediaId: null, mediaDescription: null });
      expect(source).toMatch(/^https:/);
    }
    const names = Object.values(DEMO_EXERCISES).map(({ name }) => name);
    const versions = await h.prisma.exerciseVersion.findMany({ where: { name: { in: names } } });
    expect(versions).toHaveLength(names.length);
    expect(versions.every(({ isPlaceholder }) => isPlaceholder)).toBe(true);
  });

  it('shows the clinician patients with different progress', async () => {
    const { body } = await h.get('/patient-overview', physiotherapist).expect(200);
    const rows: { displayName: string; lastSevenDays: Record<string, number>; unreviewedReports: number }[] =
      body.items;
    expect(rows).toHaveLength(DEMO_PATIENTS.length + 1);
    const row = (name: string) => rows.find(({ displayName }) => displayName === name);
    expect(row('Rajesh Kulkarni')?.lastSevenDays.completed).toBeGreaterThan(0);
    expect(row("Joseph D'Souza")?.lastSevenDays.missed).toBeGreaterThan(0);
    expect(row('Fatima Sheikh')?.unreviewedReports).toBe(1);
    expect(row('Meera Nair')?.unreviewedReports).toBe(0);
  });

  it('leaves today for the patient to do', async () => {
    const token = await h.signIn(DEMO_PATIENTS[0].email);
    const patient = await h.prisma.patientProfile.findFirstOrThrow({
      where: { displayName: DEMO_PATIENTS[0].name },
    });
    const { body } = await h.get(`/patients/${patient.id}/today`, token).expect(200);
    expect(body.sessions.length).toBeGreaterThan(0);
    for (const { performed } of body.sessions) expect(performed).toBeNull();
  });

  it('adds only the days since when it is run again', async () => {
    expect(await addDemoProgress(h.prisma)).toBe(0);
    const before = await h.prisma.exerciseSession.count();
    const added = await addDemoProgress(h.prisma, new Date(Date.now() + 3 * DAY_MS));
    expect(added).toBeGreaterThan(5);
    expect(await h.prisma.exerciseSession.count()).toBe(before + added);
  });
});
