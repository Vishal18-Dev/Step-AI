import { z } from 'zod';
import { isoDateSchema } from '../common/dates.js';
import { exerciseMediaSchema } from '../exercises/exercise.schemas.js';
import { PrescribedKind } from '../generated/prisma/enums.js';

const count = (max: number) => z.number().int().min(1).max(max).nullable();

/** An empty field means "not specified". It is shown that way and never filled in. */
const dosage = {
  sets: count(100),
  repetitions: count(1000),
  durationSeconds: count(4 * 60 * 60),
  restSeconds: count(60 * 60),
  intensity: z.string().trim().min(1).max(500).nullable(),
};

const weekdays = z
  .array(z.number().int().min(1).max(7))
  .min(1)
  .max(7)
  .refine((days) => new Set(days).size === days.length, 'has a repeated day')
  .meta({ description: 'ISO weekdays: 1 is Monday and 7 is Sunday' });

const kind = z.enum(PrescribedKind).meta({ description: 'A snack is a short activity, reported separately' });
const timesPerDay = z.number().int().min(1).max(12);

const week = z.number().int().min(1).max(52);

export const newProgramVersionSchema = z
  .object({
    replacesVersionId: z.uuid().nullable().meta({
      description: 'The version the patient follows now, or null if they have none',
    }),
    name: z.string().trim().min(1).max(120),
    startsOn: isoDateSchema.meta({ description: "First day of week 1, in the patient's calendar" }),
    weeks: week,
    sessions: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(120),
            kind,
            timesPerDay,
            weekdays,
            fromWeek: week,
            toWeek: week,
            exercises: z
              .array(
                z
                  .object({ exerciseVersionId: z.uuid(), ...dosage })
                  .refine((item) => item.repetitions !== null || item.durationSeconds !== null, {
                    message: 'needs repetitions or a duration',
                    path: ['repetitions'],
                  }),
              )
              .min(1)
              .max(50),
          })
          .refine((session) => session.kind === 'snack' || session.timesPerDay === 1, {
            message: 'can be more than once only for a snack',
            path: ['timesPerDay'],
          })
          .refine((session) => session.toWeek >= session.fromWeek, {
            message: 'ends before it starts',
            path: ['toWeek'],
          }),
      )
      .min(1)
      .max(50),
  })
  .refine((program) => program.sessions.every((session) => session.toWeek <= program.weeks), {
    message: 'has a session after the last week',
    path: ['sessions'],
  })
  .meta({ id: 'NewProgramVersion' });

export const prescribedSessionSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    kind,
    timesPerDay,
    weekdays: z.array(z.number().int()),
    fromWeek: z.number().int(),
    toWeek: z.number().int(),
    exercises: z.array(
      z
        .object({
          id: z.uuid(),
          exerciseId: z.uuid(),
          exerciseVersionId: z.uuid(),
          name: z.string(),
          instructions: z.string(),
          precautions: z.string().nullable(),
          media: exerciseMediaSchema.nullable(),
          isPlaceholder: z.boolean(),
          sets: z.number().int().nullable(),
          repetitions: z.number().int().nullable(),
          durationSeconds: z.number().int().nullable(),
          restSeconds: z.number().int().nullable(),
          intensity: z.string().nullable(),
        })
        .meta({ id: 'PrescribedExercise' }),
    ),
  })
  .meta({ id: 'PrescribedSession' });

export const programSchema = z
  .object({
    versionId: z.uuid(),
    versionNumber: z.number().int(),
    name: z.string(),
    weeks: z.number().int(),
    startsOn: isoDateSchema,
    currentWeek: z.number().int().nullable().meta({
      description: "Null before the first day and after the last week, in the patient's calendar",
    }),
    publishedBy: z.string(),
    publishedAt: z.iso.datetime(),
    sessions: z.array(prescribedSessionSchema),
  })
  .meta({ id: 'Program' });

export const currentProgramSchema = z
  .object({ program: programSchema.nullable() })
  .meta({ id: 'CurrentProgram' });

export const programHistorySchema = z
  .object({
    items: z.array(
      z
        .object({
          versionId: z.uuid(),
          versionNumber: z.number().int(),
          name: z.string(),
          weeks: z.number().int(),
          startsOn: isoDateSchema,
          publishedBy: z.string(),
          publishedAt: z.iso.datetime(),
          current: z.boolean(),
        })
        .meta({ id: 'ProgramVersionSummary' }),
    ),
  })
  .meta({ id: 'ProgramHistory' });

export type NewProgramVersion = z.infer<typeof newProgramVersionSchema>;
export type PrescribedSession = z.infer<typeof prescribedSessionSchema>;
export type Program = z.infer<typeof programSchema>;
export type ProgramHistory = z.infer<typeof programHistorySchema>;
