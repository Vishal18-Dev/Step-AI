import type { Env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';

/** Only approved exercises can be prescribed, and placeholders only where that is switched on. */
export function prescribable(env: Env): Prisma.ExerciseVersionWhereInput {
  return {
    approvedAt: { not: null },
    ...(env.ALLOW_PLACEHOLDER_EXERCISES ? {} : { isPlaceholder: false }),
  };
}
