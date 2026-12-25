import { fromDateColumn, toDateColumn } from '../common/dates.js';

const DAY_MS = 86_400_000;

/** The program week a day falls in, counting from 1. Null before the start or after the last week. */
export function programWeek(program: { startsOn: string; weeks: number }, day: string): number | null {
  const elapsed = (toDateColumn(day).getTime() - toDateColumn(program.startsOn).getTime()) / DAY_MS;
  const week = Math.floor(elapsed / 7) + 1;
  return week >= 1 && week <= program.weeks ? week : null;
}

/** ISO weekday: 1 is Monday and 7 is Sunday. */
export function isoWeekday(day: string): number {
  return toDateColumn(day).getUTCDay() || 7;
}

/** The seven days, Monday to Sunday, of the week that contains a day. */
export function weekDays(day: string): string[] {
  const monday = toDateColumn(day).getTime() - (isoWeekday(day) - 1) * DAY_MS;
  return Array.from({ length: 7 }, (_, index) => fromDateColumn(new Date(monday + index * DAY_MS)));
}

export function isPlannedOn(
  program: { startsOn: string; weeks: number },
  session: { weekdays: number[]; fromWeek: number; toWeek: number },
  day: string,
): boolean {
  const week = programWeek(program, day);
  return (
    week !== null &&
    week >= session.fromWeek &&
    week <= session.toWeek &&
    session.weekdays.includes(isoWeekday(day))
  );
}
