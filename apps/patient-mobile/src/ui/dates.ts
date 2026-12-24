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
/** The day a moment fell on, on this phone. */
export const dayOf = (moment: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(moment));
