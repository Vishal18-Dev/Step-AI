import { z } from 'zod';

/** A calendar day such as 2026-01-31, with no time or timezone. */
export const isoDateSchema = z.iso.date();
/** A moment from a client's clock. An offset is required, so the moment is never ambiguous. */
export const isoMomentSchema = z.iso.datetime({ offset: true });

/** PostgreSQL `date` columns are read and written as midnight UTC. */
export const toDateColumn = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
export const fromDateColumn = (value: Date): string => value.toISOString().slice(0, 10);

const DAY_MS = 86_400_000;
export const addDays = (day: string, days: number): string =>
  fromDateColumn(new Date(toDateColumn(day).getTime() + days * DAY_MS));

export const timezoneSchema = z.string().refine(isTimezone, 'is not a known timezone');

function isTimezone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day in a timezone at a given moment. */
export function dayInTimezone(moment: Date, timezone: string): string {
  // The Swedish locale writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, dateStyle: 'short' }).format(moment);
}
