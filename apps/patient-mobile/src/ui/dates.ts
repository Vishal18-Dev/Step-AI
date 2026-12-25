const DAY_MS = 86_400_000;

const format = (options: Intl.DateTimeFormatOptions, date: Date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(date);

/** Calendar days have no time zone, so they are read and shown as UTC. */
const parse = (day: string) => new Date(`${day}T00:00:00Z`);

export const longDay = (day: string) =>
  format({ weekday: 'long', day: 'numeric', month: 'long' }, parse(day));
export const shortDay = (day: string) => format({ day: 'numeric', month: 'short' }, parse(day));
/** 1 is Monday and 7 is Sunday. */
export const weekdayName = (weekday: number) =>
  format({ weekday: 'long' }, new Date(Date.UTC(2024, 0, weekday)));
export const addDays = (day: string, days: number) =>
  new Date(parse(day).getTime() + days * DAY_MS).toISOString().slice(0, 10);
/** The calendar day it is now in a time zone, such as 2026-01-05. */
export function dayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-');
}
export const timeAndDayOf = (moment: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(moment));
/** A time of day, from the minutes after midnight. */
export const timeOf = (minutes: number) =>
  format({ hour: 'numeric', minute: '2-digit', hour12: true }, new Date(minutes * 60_000));
/** The day a moment fell on, on this phone. */
export const dayOf = (moment: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(moment));
