import type { Env } from '../config/env.js';
import type { ExerciseVersion, Prisma } from '../generated/prisma/client.js';

/**
 * The versions that can go into a program: the newest approved one of each exercise that is not
 * retired. Placeholders count only where that is switched on.
 */
export function findPrescribable(tx: Prisma.TransactionClient, env: Env): Promise<ExerciseVersion[]> {
  return tx.exerciseVersion.findMany({
    where: {
      approvedAt: { not: null },
      exercise: { retiredAt: null },
      ...(env.ALLOW_PLACEHOLDER_EXERCISES ? {} : { isPlaceholder: false }),
    },
    distinct: ['exerciseId'],
    orderBy: [{ exerciseId: 'asc' }, { versionNumber: 'desc' }],
  });
}
