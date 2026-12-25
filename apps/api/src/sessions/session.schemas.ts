import { z } from 'zod';
import { isoDateSchema, isoMomentSchema } from '../common/dates.js';
import { Difficulty, ExerciseResult, PrescribedKind, SessionStatus } from '../generated/prisma/enums.js';
import { patientSchema } from '../patients/patient.schemas.js';
import { prescribedSessionSchema } from '../programs/program.schemas.js';
import { PLAN_STATUSES } from './session-status.js';

const occurrence = z.number().int().min(1).max(12).meta({
  description: "Which of the day's times this is, counting from 1. Always 1 except for snacks.",
});

export const performedSessionSchema = z
  .object({
    id: z.uuid(),
    prescribedSessionId: z.uuid(),
    name: z.string(),
    kind: z.enum(PrescribedKind),
    occurrence,
    programVersionNumber: z.number().int(),
    scheduledOn: isoDateSchema,
    status: z.enum(SessionStatus),
    startedAt: z.iso.datetime(),
    submittedAt: z.iso.datetime().nullable(),
    difficulty: z.enum(Difficulty).nullable(),
    comment: z.string().nullable(),
    exercises: z.array(
      z
        .object({
          prescribedExerciseId: z.uuid(),
          name: z.string(),
          result: z.enum(ExerciseResult).nullable(),
        })
        .meta({ id: 'PerformedExercise' }),
    ),
  })
  .meta({ id: 'PerformedSession' });

export const performedSessionPageSchema = z
  .object({ items: z.array(performedSessionSchema), nextCursor: z.uuid().nullable() })
  .meta({ id: 'PerformedSessionPage' });

export const todaySchema = z
  .object({
    date: isoDateSchema.meta({ description: "Today in the patient's timezone" }),
    program: z
      .object({
        name: z.string(),
        week: z.number().int().nullable(),
        weeks: z.number().int(),
        versionNumber: z.number().int(),
        publishedAt: z.iso.datetime(),
      })
      .nullable(),
    sessions: z.array(
      z
        .object({
          prescribed: prescribedSessionSchema,
          occurrence,
          performed: performedSessionSchema.nullable(),
        })
        .meta({ id: 'TodaySession' }),
    ),
  })
  .meta({ id: 'Today' });

export const upcomingSchema = z.object({ days: z.array(todaySchema) }).meta({ id: 'Upcoming' });

const clientId = z.uuid().meta({ description: 'Created by the client. Repeating it has no second effect.' });

export const startSessionSchema = z
  .object({
    id: clientId,
    prescribedSessionId: z.uuid(),
    scheduledOn: isoDateSchema,
    occurrence: occurrence.default(1),
    startedAt: isoMomentSchema,
  })
  .meta({ id: 'StartSession' });

export const recordExerciseSchema = z
  .object({
    id: clientId,
    prescribedExerciseId: z.uuid(),
    result: z.enum(ExerciseResult),
    recordedAt: isoMomentSchema,
  })
  .meta({ id: 'RecordExercise' });

export const submitSessionSchema = z
  .object({
    submittedAt: isoMomentSchema,
    difficulty: z.enum(Difficulty).nullable(),
    comment: z.string().trim().min(1).max(2000).nullable(),
  })
  .meta({ id: 'SubmitSession' });

export const progressSchema = z
  .object({
    today: isoDateSchema,
    days: z
      .array(
        z
          .object({
            date: isoDateSchema,
            items: z.array(
              z
                .object({
                  name: z.string(),
                  kind: z.enum(PrescribedKind),
                  occurrence,
                  prescribedSessionId: z.uuid(),
                  status: z.enum(PLAN_STATUSES),
                  performed: performedSessionSchema.nullable(),
                })
                .meta({ id: 'ProgressItem' }),
            ),
          })
          .meta({ id: 'ProgressDay' }),
      )
      .meta({ description: 'Seven days, starting on Monday' }),
  })
  .meta({ id: 'Progress' });

const tallySchema = z
  .object({
    due: z.number().int().meta({ description: 'Everything below added up' }),
    completed: z.number().int(),
    partially_completed: z.number().int(),
    skipped: z.number().int(),
    in_progress: z.number().int(),
    missed: z.number().int(),
  })
  .meta({ id: 'Tally', description: 'Leaves out what is planned and can still be recorded in time' });

export const adherenceSchema = z
  .object({
    today: isoDateSchema,
    missedAfterDays: z.number().int(),
    weeks: z
      .array(
        z
          .object({ startsOn: isoDateSchema, session: tallySchema, snack: tallySchema })
          .meta({ id: 'AdherenceWeek' }),
      )
      .meta({ description: 'Newest first, from the first week that had something planned' }),
  })
  .meta({ id: 'Adherence' });

export const patientOverviewPageSchema = z
  .object({
    items: z.array(
      patientSchema
        .extend({
          lastSevenDays: tallySchema.meta({ description: 'Sessions only, up to and including today' }),
          unreviewedReports: z.number().int(),
        })
        .meta({ id: 'PatientOverview' }),
    ),
    nextCursor: z.uuid().nullable(),
  })
  .meta({ id: 'PatientOverviewPage' });

export type Tally = z.infer<typeof tallySchema>;
export type Adherence = z.infer<typeof adherenceSchema>;
export type PatientOverviewPage = z.infer<typeof patientOverviewPageSchema>;
export type PerformedSession = z.infer<typeof performedSessionSchema>;
export type PerformedSessionPage = z.infer<typeof performedSessionPageSchema>;
export type Progress = z.infer<typeof progressSchema>;
export type Today = z.infer<typeof todaySchema>;
export type Upcoming = z.infer<typeof upcomingSchema>;
export type StartSession = z.infer<typeof startSessionSchema>;
export type RecordExercise = z.infer<typeof recordExerciseSchema>;
export type SubmitSession = z.infer<typeof submitSessionSchema>;
