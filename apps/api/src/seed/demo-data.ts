import { createHash } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { addDays, dayInTimezone, fromDateColumn, toDateColumn } from '../common/dates.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { ExerciseResult, Role } from '../generated/prisma/enums.js';
import { isoWeekday, isPlannedOn, programWeek } from '../programs/schedule.js';
import { statusFromResults } from '../sessions/session-status.js';
import { WORDING } from '../wording/wording.js';
import { DEMO_EXERCISES, type DemoExerciseKey } from './demo-exercises.js';
import { DEMO_NEW_PATIENT, DEMO_PATIENTS, DEMO_PROGRAMS, DEMO_STAFF, type Habit } from './demo-people.js';

const TIMEZONE = 'Asia/Kolkata';
const MINUTE = 60_000;

/** A time on a day in India, which has one UTC offset all year. */
const at = (day: string, hour: number, minute = 0): Date =>
  new Date(new Date(`${day}T00:00:00+05:30`).getTime() + (hour * 60 + minute) * MINUTE);

/** The same number from 0 to 1 every time for the same words, so a second run agrees with the first. */
const chance = (...words: (string | number)[]): number =>
  createHash('sha256').update(words.join('|')).digest().readUInt32BE(0) / 2 ** 32;

/** Fills an empty database with made-up staff, exercises, patients and programs. */
export async function createDemoData(prisma: PrismaClient, password: string, now = new Date()) {
  const today = dayInTimezone(now, TIMEZONE);
  const passwordHash = await hashPassword(password);
  const longestAgo = Math.max(...DEMO_PATIENTS.map(({ weeksAgo }) => weeksAgo));
  // Mondays, so that program weeks match the calendar weeks people see.
  const weekStart = (weeksAgo: number) => addDays(today, 1 - isoWeekday(today) - weeksAgo * 7);
  const opened = at(addDays(weekStart(longestAgo), -7), 10);

  const createUser = async (person: { email: string; name: string }, role: Role, createdAt: Date) => {
    const { email, name } = person;
    const user = await prisma.user.create({ data: { email, name, role, emailVerified: true, createdAt } });
    await prisma.account.create({
      data: { userId: user.id, accountId: user.id, providerId: 'credential', password: passwordHash },
    });
    return user;
  };
  const createClinician = async (person: { email: string; name: string }, canApproveExercises: boolean) => {
    const user = await createUser(person, 'clinician', opened);
    return prisma.clinicianProfile.create({
      data: { userId: user.id, displayName: person.name, canApproveExercises, createdAt: opened },
    });
  };

  const lead = await createClinician(DEMO_STAFF.lead, true);
  const physiotherapist = await createClinician(DEMO_STAFF.physiotherapist, false);

  const versions = new Map<DemoExerciseKey, string>();
  for (const [key, { name, instructions, precautions }] of Object.entries(DEMO_EXERCISES)) {
    const exercise = await prisma.exercise.create({
      data: {
        createdAt: opened,
        versions: {
          create: {
            versionNumber: 1,
            name,
            instructions,
            precautions,
            isPlaceholder: true,
            writtenById: physiotherapist.id,
            createdAt: opened,
            submittedAt: opened,
            approvedAt: opened,
            approvedById: lead.id,
          },
        },
      },
      include: { versions: true },
    });
    for (const { id } of exercise.versions) versions.set(key as DemoExerciseKey, id);
  }
  const versionOf = (key: DemoExerciseKey): string => {
    const id = versions.get(key);
    if (!id) throw new Error(`No demo exercise called ${key}`);
    return id;
  };

  for (const person of DEMO_PATIENTS) {
    const startsOn = weekStart(person.weeksAgo);
    const joined = at(addDays(startsOn, -2), 11);
    const user = await createUser(person, 'patient', joined);
    const plan = DEMO_PROGRAMS[person.program];
    const patient = await prisma.patientProfile.create({
      data: {
        userId: user.id,
        displayName: person.name,
        timezone: TIMEZONE,
        createdAt: joined,
        assignments: { create: { clinicianId: physiotherapist.id, startedAt: joined } },
        privacyAcceptances: {
          create: { version: WORDING.privacy.version, acceptedAt: joined, receivedAt: joined },
        },
      },
    });
    const program = await prisma.program.create({ data: { patientId: patient.id, createdAt: joined } });
    const version = await prisma.programVersion.create({
      data: {
        programId: program.id,
        versionNumber: 1,
        name: plan.name,
        weeks: person.weeks,
        createdById: physiotherapist.id,
        createdAt: joined,
      },
    });
    for (const session of plan.sessions) {
      await prisma.prescribedSession.create({
        data: {
          programVersionId: version.id,
          name: session.name,
          kind: session.kind ?? 'session',
          timesPerDay: session.timesPerDay ?? 1,
          weekdays: session.weekdays,
          fromWeek: 1,
          toWeek: person.weeks,
          exercises: {
            create: session.exercises.map(([key, dose], index) => ({
              exerciseVersionId: versionOf(key),
              position: index + 1,
              sets: dose.sets,
              repetitions: dose.repetitions,
              durationSeconds: dose.seconds,
              restSeconds: dose.rest,
              intensity: dose.intensity,
            })),
          },
        },
      });
    }
    // Publishing locks the version, so it comes after its sessions.
    await prisma.programVersion.update({ where: { id: version.id }, data: { publishedAt: joined } });
    await prisma.programAssignment.create({
      data: {
        patientId: patient.id,
        programVersionId: version.id,
        startsOn: toDateColumn(startsOn),
        assignedAt: joined,
      },
    });

    for (const report of person.reports) {
      const day = addDays(today, -report.daysAgo);
      const label = WORDING.discomfort.options.find(({ id }) => id === report.option)?.label;
      if (!label) throw new Error(`No discomfort option called ${report.option}`);
      const id = demoId('report', person.email, report.daysAgo);
      const reportedAt = at(day, 19, 20);
      await prisma.discomfortReport.create({
        data: {
          id,
          patientId: patient.id,
          options: [label],
          comment: report.comment,
          reportedAt,
          receivedAt: reportedAt,
        },
      });
      if (report.reviewed) {
        await prisma.discomfortReview.create({
          data: { reportId: id, reviewedById: physiotherapist.id, reviewedAt: at(addDays(day, 1), 10, 15) },
        });
      }
    }
  }

  await prisma.patientProfile.create({
    data: {
      displayName: DEMO_NEW_PATIENT,
      timezone: TIMEZONE,
      assignments: { create: { clinicianId: physiotherapist.id } },
    },
  });
  await addDemoProgress(prisma, now);
}

/**
 * Fills in what the demo patients did on every day up to yesterday. Running it again later adds only
 * the days since, so a demo never looks abandoned. Anything done by hand in the app is left alone.
 */
export async function addDemoProgress(prisma: PrismaClient, now = new Date()): Promise<number> {
  const today = dayInTimezone(now, TIMEZONE);
  let added = 0;
  for (const person of DEMO_PATIENTS) {
    const patient = await prisma.patientProfile.findFirst({
      where: { user: { email: person.email } },
      select: {
        id: true,
        exerciseSessions: { select: { prescribedSessionId: true, scheduledOn: true, occurrence: true } },
        programAssignments: {
          // Someone may have given them a new program during a demo. That one is theirs to follow by hand.
          where: { endedAt: null, programVersion: { versionNumber: 1 } },
          include: { programVersion: { include: { sessions: { include: { exercises: true } } } } },
        },
      },
    });
    if (!patient) continue;
    const slotKey = (id: string, day: string, occurrence: number) => `${id}|${day}|${occurrence}`;
    const recorded = new Set(
      patient.exerciseSessions.map((s) =>
        slotKey(s.prescribedSessionId, fromDateColumn(s.scheduledOn), s.occurrence),
      ),
    );

    for (const { startsOn, programVersion } of patient.programAssignments) {
      const program = { startsOn: fromDateColumn(startsOn), weeks: programVersion.weeks };
      for (let day = program.startsOn; day < today; day = addDays(day, 1)) {
        const week = programWeek(program, day);
        if (week === null) break;
        const habit = person.habits[Math.min(week, person.habits.length) - 1] ?? person.habits[0];

        for (const session of programVersion.sessions) {
          if (!isPlannedOn(program, session, day)) continue;
          for (let occurrence = 1; occurrence <= session.timesPerDay; occurrence += 1) {
            if (recorded.has(slotKey(session.id, day, occurrence))) continue;
            const seed = [person.email, session.name, day, occurrence] as const;
            const results = resultsFor(habit, session.exercises.length, seed);
            if (!results) continue;

            const isSnack = session.kind === 'snack';
            const hour = isSnack ? 9 + (occurrence - 1) * 5 : chance(...seed, 'hour') < 0.7 ? 7 : 18;
            const startedAt = at(day, hour, Math.floor(chance(...seed, 'minute') * 50));
            const status = statusFromResults(results);
            const minutes = status === 'skipped' ? 1 : isSnack ? 8 : 26;
            const submittedAt = new Date(startedAt.getTime() + minutes * MINUTE);
            const says = !isSnack && status !== 'skipped';
            const comment = person.comments[Math.floor(chance(...seed, 'which') * person.comments.length)];
            await prisma.exerciseSession.create({
              data: {
                id: demoId('session', ...seed, session.id),
                patientId: patient.id,
                prescribedSessionId: session.id,
                scheduledOn: toDateColumn(day),
                occurrence,
                status,
                startedAt,
                startReceivedAt: startedAt,
                submittedAt,
                submitReceivedAt: submittedAt,
                difficulty: says ? difficultyFor(week, chance(...seed, 'difficulty')) : null,
                comment: says && chance(...seed, 'comment') < 0.2 ? comment : null,
                records: {
                  create: session.exercises.map((exercise, index) => ({
                    id: demoId('record', ...seed, exercise.id),
                    prescribedExerciseId: exercise.id,
                    result: results[index] ?? 'done',
                    recordedAt: submittedAt,
                    receivedAt: submittedAt,
                  })),
                },
              },
            });
            added += 1;
          }
        }
      }
    }
  }
  return added;
}

/** What they said about each exercise, or null for a session they missed. */
function resultsFor(
  habit: Habit,
  count: number,
  seed: readonly (string | number)[],
): ExerciseResult[] | null {
  const roll = chance(...seed, 'outcome');
  if (roll < habit.completed) return Array<ExerciseResult>(count).fill('done');
  if (roll < habit.completed + habit.partly) {
    // The last exercise is the one they cut short, or left out when there were several.
    return Array.from({ length: count }, (_, index) =>
      index < count - 1 ? 'done' : count > 1 && chance(...seed, 'last') < 0.5 ? 'skipped' : 'partly_done',
    );
  }
  if (roll < habit.completed + habit.partly + habit.skipped)
    return Array<ExerciseResult>(count).fill('skipped');
  return null;
}

/** Sessions tend to feel easier as the weeks go by. */
function difficultyFor(week: number, roll: number) {
  if (roll < 0.1 + week * 0.05) return 'easy';
  return roll < 0.9 - Math.max(0, 3 - week) * 0.1 ? 'manageable' : 'hard';
}

/** A UUID made from words, so the same thing always gets the same id. */
function demoId(...words: (string | number)[]): string {
  const hex = createHash('sha256').update(words.join('|')).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
