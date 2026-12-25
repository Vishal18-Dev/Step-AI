import type { Today } from '@step-ai/contracts';

/** Times are minutes after midnight, on the phone's own clock. */
export interface ReminderSettings {
  sessions: boolean;
  snacks: boolean;
  sessionTime: number;
  /** No reminder ever comes before `from` or after `to`. */
  from: number;
  to: number;
}

export const DEFAULT_SETTINGS: ReminderSettings = {
  // The patient has to ask for reminders. Their phone then asks for permission.
  sessions: false,
  snacks: false,
  sessionTime: 9 * 60,
  from: 8 * 60,
  to: 20 * 60,
};

export const STEP_MINUTES = 30;
const LAST_TIME = 24 * 60 - STEP_MINUTES;

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Moves one time by a step and keeps the others sensible around it. */
export function moveTime(
  settings: ReminderSettings,
  time: 'sessionTime' | 'from' | 'to',
  steps: number,
): ReminderSettings {
  const moved = settings[time] + steps * STEP_MINUTES;
  const from = time === 'from' ? between(moved, 0, settings.to - STEP_MINUTES) : settings.from;
  const to = time === 'to' ? between(moved, settings.from + STEP_MINUTES, LAST_TIME) : settings.to;
  const sessionTime = between(time === 'sessionTime' ? moved : settings.sessionTime, from, to);
  return { ...settings, from, to, sessionTime };
}

export interface Reminder {
  kind: 'session' | 'snack';
  at: Date;
}

/** iPhones keep at most 64 waiting notifications for an app and drop the rest. */
export const MAX_REMINDERS = 60;

/**
 * When to remind, from the plan the phone already has. One reminder a day covers all sessions. Snacks
 * are spread evenly over the hours the patient allows. What was already recorded gets no reminder.
 */
export function planReminders(days: Today[], settings: ReminderSettings, now: Date): Reminder[] {
  const reminders = days.flatMap((day): Reminder[] => {
    const at = (minutes: number) => {
      const [year = 0, month = 1, date = 1] = day.date.split('-').map(Number);
      return new Date(year, month - 1, date, 0, Math.round(minutes));
    };
    const ofKind = (kind: Reminder['kind']) =>
      day.sessions.filter(({ prescribed }) => prescribed.kind === kind);
    const isRecorded = ({ performed }: Today['sessions'][number]) => Boolean(performed?.submittedAt);

    const snacks = ofKind('snack');
    const gap = (settings.to - settings.from) / snacks.length;
    return [
      ...(settings.sessions && ofKind('session').some((session) => !isRecorded(session))
        ? [{ kind: 'session' as const, at: at(settings.sessionTime) }]
        : []),
      ...(settings.snacks
        ? snacks
            .map((_, index) => ({ kind: 'snack' as const, at: at(settings.from + gap * (index + 0.5)) }))
            // Each one already recorded takes away the earliest reminder.
            .slice(snacks.filter(isRecorded).length)
        : []),
    ];
  });
  return reminders
    .filter(({ at }) => at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_REMINDERS);
}
