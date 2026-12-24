import type { PrescribedSession } from '@step-ai/contracts';

/**
 * How long a session takes, in whole minutes, or null if the clinician gave no duration for some
 * exercise. Repetitions are never turned into time, because that would be a guess.
 */
export function estimatedMinutes({ exercises }: PrescribedSession): number | null {
  let seconds = 0;
  for (const { sets, durationSeconds, restSeconds } of exercises) {
    if (durationSeconds === null) return null;
    const times = sets ?? 1;
    seconds += times * durationSeconds + (times - 1) * (restSeconds ?? 0);
  }
  return Math.ceil(seconds / 60);
}
