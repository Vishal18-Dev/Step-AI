/** A day such as 2026-01-31, ready to format. It has no timezone, so it is always shown in UTC. */
export function calendarDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}
calendarDay.format = { dateStyle: 'medium', timeZone: 'UTC' } as const;

/** Any Monday: only the weekday is shown. */
const MONDAY = Date.UTC(2024, 0, 1);
export function isoWeekdayDate(weekday: number): Date {
  return new Date(MONDAY + (weekday - 1) * 86_400_000);
}
isoWeekdayDate.format = { weekday: 'short', timeZone: 'UTC' } as const;

/** The calendar day in a timezone at a given moment. The Swedish locale writes it as YYYY-MM-DD. */
export function dayIn(timezone: string, moment: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(new Date(moment));
}
