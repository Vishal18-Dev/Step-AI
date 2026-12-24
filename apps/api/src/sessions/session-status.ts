import { addDays } from '../common/dates.js';
import type { ExerciseResult, SessionStatus } from '../generated/prisma/enums.js';

/** What a session counts as, from what the patient said about each exercise in it. */
export function statusFromResults(results: ExerciseResult[]): Exclude<SessionStatus, 'in_progress'> {
  if (results.every((result) => result === 'done')) return 'completed';
  if (results.every((result) => result === 'skipped')) return 'skipped';
  return 'partially_completed';
}

/**
 * How many days after its own day a session can still be recorded before it counts as missed.
 * 0 means it is missed once its day has ended. The clinical lead has not confirmed this yet, and
 * this is the only place to change it: missed is worked out on reading and never stored.
 */
export const MISSED_AFTER_DAYS = 0;

export const PLAN_STATUSES = [
  'planned',
  'in_progress',
  'completed',
  'partially_completed',
  'skipped',
  'missed',
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** A session recorded late has its own status, so it stops counting as missed. */
export function planStatus(recorded: SessionStatus | null, day: string, today: string): PlanStatus {
  if (recorded) return recorded;
  return addDays(day, MISSED_AFTER_DAYS) < today ? 'missed' : 'planned';
}
