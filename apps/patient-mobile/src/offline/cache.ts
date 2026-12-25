import type { PerformedSession, Today, Upcoming } from '@step-ai/contracts';
import type { ApiResult } from '@/api/client';
import { addDays, dayIn } from '@/ui/dates';
import { store } from './store';

const PREFIX = 'cache:';
const dayKey = (patientId: string, date: string) => `${patientId}:day:${date}`;

async function write(key: string, data: unknown): Promise<void> {
  try {
    await store.write(PREFIX + key, JSON.stringify({ savedAt: new Date().toISOString(), data }));
  } catch {
    // The app still works online without a copy.
  }
}

async function read<T>(key: string): Promise<{ data: T; savedAt: string } | null> {
  try {
    const saved = await store.read(PREFIX + key);
    return saved ? (JSON.parse(saved) as { data: T; savedAt: string }) : null;
  } catch {
    return null;
  }
}

/** The server could not answer. Anything it did say, such as "signed out", must be respected. */
const hasNoAnswer = (result: ApiResult<unknown>) =>
  'error' in result &&
  (result.error === 'unreachable' || (result.error === 'failed' && (result.status ?? 500) >= 500));

/** Keeps a copy of what the server said, and falls back to the last copy when it cannot answer. */
export async function withCopy<T>(key: string, request: Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  const result = await request;
  if ('data' in result) await write(key, result.data);
  return hasNoAnswer(result) ? ((await read<T>(key)) ?? result) : result;
}

/** Like `withCopy`, but the server decides which day "today" is, so the copy is kept by its date. */
export async function withDayCopy(
  patientId: string,
  expectedDate: string,
  request: Promise<ApiResult<Today>>,
): Promise<ApiResult<Today>> {
  const result = await request;
  if ('data' in result) await write(dayKey(patientId, result.data.date), result.data);
  return hasNoAnswer(result) ? ((await read<Today>(dayKey(patientId, expectedDate))) ?? result) : result;
}

/** Replaces the copies of all days, so none of an old program is left. */
export async function keepUpcoming(patientId: string, { days }: Upcoming): Promise<void> {
  await store.removeAll(PREFIX + dayKey(patientId, ''));
  for (const day of days) await write(dayKey(patientId, day.date), day);
}

/** The days from today on that the phone has a copy of, in order. */
export async function readUpcoming(
  patientId: string,
  timezone: string,
): Promise<{ day: Today; savedAt: number }[]> {
  const today = dayIn(timezone);
  const found = [];
  for (let index = 0; index < 14; index++) {
    const copy = await read<Today>(dayKey(patientId, addDays(today, index)));
    if (copy) found.push({ day: copy.data, savedAt: new Date(copy.savedAt).getTime() });
  }
  return found;
}

/** Puts a session that the server just confirmed into the copy of its day. */
export async function keepPerformed(patientId: string, performed: PerformedSession): Promise<void> {
  const saved = await read<Today>(dayKey(patientId, performed.scheduledOn));
  if (saved) await write(dayKey(patientId, performed.scheduledOn), withPerformed(saved.data, performed));
}

export function withPerformed(day: Today, performed: PerformedSession): Today {
  if (day.date !== performed.scheduledOn) return day;
  return {
    ...day,
    sessions: day.sessions.map((session) =>
      session.prescribed.id === performed.prescribedSessionId && session.occurrence === performed.occurrence
        ? { ...session, performed }
        : session,
    ),
  };
}

export async function forgetCopies(): Promise<void> {
  await store.removeAll(PREFIX);
}
