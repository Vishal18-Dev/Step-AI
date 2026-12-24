import type { ExerciseChoice, NewProgramVersion, PrescribedSession, Program } from '@step-ai/contracts';

/** A program while it is being written. Numbers stay as typed text until it is published. */
export interface ProgramDraft {
  name: string;
  startsOn: string;
  weeks: string;
  sessions: SessionDraft[];
}
export interface SessionDraft {
  key: string;
  name: string;
  kind: PrescribedSession['kind'];
  /** Only used for a snack. */
  timesPerDay: string;
  weekdays: number[];
  fromWeek: string;
  toWeek: string;
  exercises: ExerciseDraft[];
}
export interface ExerciseDraft {
  key: string;
  exerciseId: string;
  /** The version it had in the program this draft started from. */
  previousVersionId: string | null;
  /** Shown when the exercise can't be prescribed any more. */
  previousName: string | null;
  sets: string;
  repetitions: string;
  durationSeconds: string;
  restSeconds: string;
  intensity: string;
}

export const DOSAGE_LIMITS = { sets: 100, repetitions: 1000, durationSeconds: 14_400, restSeconds: 3600 };
export type DosageNumber = keyof typeof DOSAGE_LIMITS;
export const DOSAGE_NUMBERS = Object.keys(DOSAGE_LIMITS) as DosageNumber[];

const newKey = () => crypto.randomUUID();
const asText = (value: number | null) => value?.toString() ?? '';

export function emptyExercise(): ExerciseDraft {
  return {
    key: newKey(),
    exerciseId: '',
    previousVersionId: null,
    previousName: null,
    sets: '',
    repetitions: '',
    durationSeconds: '',
    restSeconds: '',
    intensity: '',
  };
}

export function emptySession(weeks: string): SessionDraft {
  return {
    key: newKey(),
    name: '',
    kind: 'session',
    timesPerDay: '1',
    weekdays: [],
    fromWeek: '1',
    toWeek: weeks,
    exercises: [emptyExercise()],
  };
}

export function copySession(session: SessionDraft): SessionDraft {
  return {
    ...session,
    key: newKey(),
    exercises: session.exercises.map((exercise) => ({ ...exercise, key: newKey() })),
  };
}

/** `startsOn` is left out when copying from another patient, because their first day is not this one's. */
export function draftFrom(program: Program | null, keepStart: boolean): ProgramDraft {
  if (!program) return { name: '', startsOn: '', weeks: '', sessions: [emptySession('')] };
  return {
    name: program.name,
    startsOn: keepStart ? program.startsOn : '',
    weeks: String(program.weeks),
    sessions: program.sessions.map((session) => ({
      key: session.id,
      name: session.name,
      kind: session.kind,
      timesPerDay: String(session.timesPerDay),
      weekdays: session.weekdays,
      fromWeek: String(session.fromWeek),
      toWeek: String(session.toWeek),
      exercises: session.exercises.map((exercise) => ({
        key: exercise.id,
        exerciseId: exercise.exerciseId,
        previousVersionId: exercise.exerciseVersionId,
        previousName: exercise.name,
        sets: asText(exercise.sets),
        repetitions: asText(exercise.repetitions),
        durationSeconds: asText(exercise.durationSeconds),
        restSeconds: asText(exercise.restSeconds),
        intensity: exercise.intensity ?? '',
      })),
    })),
  };
}

export type DraftProblem =
  | { code: 'noSessions' }
  | { code: 'noDays' | 'noExercises' | 'weeksBackwards' | 'afterLastWeek'; session: string }
  | { code: 'noExerciseChosen' | 'noAmount'; session: string; position: number };

/** What the browser's own field checks can't see. The API checks everything again. */
export function problemsIn(draft: ProgramDraft, choices: ExerciseChoice[]): DraftProblem[] {
  if (draft.sessions.length === 0) return [{ code: 'noSessions' }];
  const available = new Set(choices.map(({ exerciseId }) => exerciseId));
  return draft.sessions.flatMap((session) => {
    const problems: DraftProblem[] = [];
    if (session.weekdays.length === 0) problems.push({ code: 'noDays', session: session.name });
    if (session.exercises.length === 0) problems.push({ code: 'noExercises', session: session.name });
    if (Number(session.toWeek) < Number(session.fromWeek)) {
      problems.push({ code: 'weeksBackwards', session: session.name });
    }
    if (Number(session.toWeek) > Number(draft.weeks)) {
      problems.push({ code: 'afterLastWeek', session: session.name });
    }
    session.exercises.forEach((exercise, index) => {
      const where = { session: session.name, position: index + 1 };
      if (!available.has(exercise.exerciseId)) problems.push({ code: 'noExerciseChosen', ...where });
      if (!exercise.repetitions && !exercise.durationSeconds) problems.push({ code: 'noAmount', ...where });
    });
    return problems;
  });
}

const asNumber = (text: string) => (text === '' ? null : Number(text));

export function toRequest(
  draft: ProgramDraft,
  choices: ExerciseChoice[],
  replacesVersionId: string | null,
): NewProgramVersion {
  const versions = new Map(choices.map(({ exerciseId, versionId }) => [exerciseId, versionId]));
  return {
    replacesVersionId,
    name: draft.name,
    startsOn: draft.startsOn,
    weeks: Number(draft.weeks),
    sessions: draft.sessions.map((session) => ({
      name: session.name,
      kind: session.kind,
      timesPerDay: session.kind === 'snack' ? Number(session.timesPerDay) : 1,
      weekdays: [...session.weekdays].sort((a, b) => a - b),
      fromWeek: Number(session.fromWeek),
      toWeek: Number(session.toWeek),
      exercises: session.exercises.map((exercise) => ({
        exerciseVersionId: versions.get(exercise.exerciseId) ?? '',
        sets: asNumber(exercise.sets),
        repetitions: asNumber(exercise.repetitions),
        durationSeconds: asNumber(exercise.durationSeconds),
        restSeconds: asNumber(exercise.restSeconds),
        intensity: exercise.intensity.trim() || null,
      })),
    })),
  };
}
