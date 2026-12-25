import type { ExerciseResult, SessionStatus } from '../generated/prisma/enums.js';

/** What a session counts as, from what the patient said about each exercise in it. */
export function statusFromResults(results: ExerciseResult[]): Exclude<SessionStatus, 'in_progress'> {
  if (results.every((result) => result === 'done')) return 'completed';
  if (results.every((result) => result === 'skipped')) return 'skipped';
  return 'partially_completed';
}
