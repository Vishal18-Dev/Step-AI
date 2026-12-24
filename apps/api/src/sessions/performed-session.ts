import { fromDateColumn } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import { sessionsWithExercises } from '../programs/programs.service.js';
import type { PerformedSession } from './session.schemas.js';

export const performed = {
  prescribedSession: {
    include: {
      ...sessionsWithExercises.include,
      programVersion: { select: { versionNumber: true } },
    },
  },
  records: { orderBy: { sequence: 'asc' } },
} satisfies Prisma.ExerciseSessionInclude;

export type SessionRow = Prisma.ExerciseSessionGetPayload<{ include: typeof performed }>;

export function toPerformed(row: SessionRow): PerformedSession {
  // Records are in the order received, so the last answer for each exercise wins.
  const results = new Map(row.records.map((record) => [record.prescribedExerciseId, record.result]));
  return {
    id: row.id,
    prescribedSessionId: row.prescribedSessionId,
    name: row.prescribedSession.name,
    kind: row.prescribedSession.kind,
    occurrence: row.occurrence,
    programVersionNumber: row.prescribedSession.programVersion.versionNumber,
    scheduledOn: fromDateColumn(row.scheduledOn),
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    difficulty: row.difficulty,
    comment: row.comment,
    exercises: row.prescribedSession.exercises.map((item) => ({
      prescribedExerciseId: item.id,
      name: item.exerciseVersion.name,
      result: results.get(item.id) ?? null,
    })),
  };
}
