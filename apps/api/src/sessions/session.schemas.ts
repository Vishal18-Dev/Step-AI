import { z } from 'zod';
import { isoDateSchema, isoMomentSchema } from '../common/dates.js';
import { ExerciseResult, SessionStatus } from '../generated/prisma/enums.js';
import { prescribedSessionSchema } from '../programs/program.schemas.js';

export const performedSessionSchema = z
  .object({
    id: z.uuid(),
    prescribedSessionId: z.uuid(),
    name: z.string(),
    programVersionNumber: z.number().int(),
    scheduledOn: isoDateSchema,
    status: z.enum(SessionStatus),
    startedAt: z.iso.datetime(),
    submittedAt: z.iso.datetime().nullable(),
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
      .object({ name: z.string(), week: z.number().int().nullable(), weeks: z.number().int() })
      .nullable(),
    sessions: z.array(
      z
        .object({ prescribed: prescribedSessionSchema, performed: performedSessionSchema.nullable() })
        .meta({ id: 'TodaySession' }),
    ),
  })
  .meta({ id: 'Today' });

const clientId = z.uuid().meta({ description: 'Created by the client. Repeating it has no second effect.' });

export const startSessionSchema = z
  .object({
    id: clientId,
    prescribedSessionId: z.uuid(),
    scheduledOn: isoDateSchema,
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

export const submitSessionSchema = z.object({ submittedAt: isoMomentSchema }).meta({ id: 'SubmitSession' });

export type PerformedSession = z.infer<typeof performedSessionSchema>;
export type PerformedSessionPage = z.infer<typeof performedSessionPageSchema>;
export type Today = z.infer<typeof todaySchema>;
export type StartSession = z.infer<typeof startSessionSchema>;
export type RecordExercise = z.infer<typeof recordExerciseSchema>;
export type SubmitSession = z.infer<typeof submitSessionSchema>;
