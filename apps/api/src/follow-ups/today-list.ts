import type { Slot } from '../sessions/day-plans.js';
import { planStatus, type PlanStatus } from '../sessions/session-status.js';

/** One missed session happens to everyone. From this many in a row, the patient is on the list. */
export const MISSED_IN_A_ROW = 2;

export const DAY_STATES = ['nothing_due', 'completed', 'partly', 'skipped', 'missed', 'open'] as const;
type DayState = (typeof DAY_STATES)[number];

const sessionsOf = (slots: Slot[] | undefined) =>
  (slots ?? []).filter(({ prescribed }) => prescribed.kind === 'session');

/** What a whole day's sessions come to, for a small picture of the last two weeks. */
export function dayState(slots: Slot[] | undefined, day: string, today: string): DayState {
  const statuses = sessionsOf(slots).map(({ session }) => planStatus(session?.status ?? null, day, today));
  if (statuses.length === 0) return 'nothing_due';
  const all = (status: PlanStatus) => statuses.every((one) => one === status);
  if (all('completed')) return 'completed';
  if (all('missed')) return 'missed';
  if (all('skipped')) return 'skipped';
  return statuses.some((status) => status === 'planned' || status === 'in_progress') ? 'open' : 'partly';
}

/**
 * How many sessions in a row went unrecorded, counting back from the last one that has passed. A
 * skipped session ends the row, because the patient did answer. Days up to and including `since`, the
 * day someone last got in touch, no longer count.
 */
export function missedInARow(
  plan: Map<string, Slot[]>,
  daysNewestFirst: string[],
  today: string,
  since: string | null,
): number {
  let missed = 0;
  for (const day of daysNewestFirst) {
    if (day >= today) continue;
    if (since !== null && day <= since) break;
    for (const { session } of sessionsOf(plan.get(day)).toReversed()) {
      if (planStatus(session?.status ?? null, day, today) !== 'missed') return missed;
      missed += 1;
    }
  }
  return missed;
}
