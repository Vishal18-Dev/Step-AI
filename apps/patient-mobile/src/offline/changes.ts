import type {
  ExerciseResult,
  NewDiscomfortReport,
  PerformedSession,
  SubmitSession,
  Today,
} from '@step-ai/contracts';
import type { StartSession } from '@/api/exercise-api';

/** Something the patient did. The id is made here, so sending it twice counts once. */
export type Change = { id: string; about: string } & (
  | { kind: 'start'; sessionId: string; body: StartSession }
  | {
      kind: 'record';
      sessionId: string;
      body: { id: string; prescribedExerciseId: string; result: ExerciseResult; recordedAt: string };
    }
  | { kind: 'submit'; sessionId: string; body: SubmitSession }
  | { kind: 'discomfort'; body: NewDiscomfortReport }
);

/** Waiting to be sent, or refused by the server and kept until the patient has read about it. */
export type OutboxItem = Change & { refused?: true };

/** The day as the patient left it: what the server said, plus what has not been sent yet. */
export function withChanges(day: Today, items: OutboxItem[]): Today {
  return {
    ...day,
    sessions: day.sessions.map((session) => {
      let { performed } = session;
      for (const item of items) {
        if (item.refused || item.kind === 'discomfort') continue;
        if (item.kind === 'start') {
          const { body } = item;
          const isThis =
            body.prescribedSessionId === session.prescribed.id &&
            body.occurrence === session.occurrence &&
            body.scheduledOn === day.date;
          if (isThis && !performed) {
            performed = {
              id: item.sessionId,
              prescribedSessionId: session.prescribed.id,
              name: session.prescribed.name,
              kind: session.prescribed.kind,
              occurrence: session.occurrence,
              programVersionNumber: day.program?.versionNumber ?? 1,
              scheduledOn: day.date,
              status: 'in_progress',
              startedAt: body.startedAt,
              submittedAt: null,
              difficulty: null,
              comment: null,
              exercises: session.prescribed.exercises.map(({ id, name }) => ({
                prescribedExerciseId: id,
                name,
                result: null,
              })),
            };
          }
        } else if (performed && performed.id === item.sessionId && !performed.submittedAt) {
          performed =
            item.kind === 'record' ? withResult(performed, item.body) : submitted(performed, item.body);
        }
      }
      return { ...session, performed };
    }),
  };
}

function withResult(
  session: PerformedSession,
  { prescribedExerciseId, result }: { prescribedExerciseId: string; result: ExerciseResult },
): PerformedSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise) =>
      exercise.prescribedExerciseId === prescribedExerciseId ? { ...exercise, result } : exercise,
    ),
  };
}

/** Shows the same status that the server will work out from the same answers. */
function submitted(session: PerformedSession, body: SubmitSession): PerformedSession {
  const all = (wanted: ExerciseResult) => session.exercises.every(({ result }) => result === wanted);
  const status = all('done') ? 'completed' : all('skipped') ? 'skipped' : 'partially_completed';
  return { ...session, ...body, status };
}

/**
 * The server's record always wins. Refusing a start also refuses the answers that depend on it. A
 * discomfort report does not depend on it, so it is still sent, without the session.
 */
export function withRefusal(items: OutboxItem[], refused: OutboxItem): OutboxItem[] {
  return items.map((item): OutboxItem => {
    if (item.id === refused.id) return { ...item, refused: true };
    if (refused.kind !== 'start') return item;
    if (item.kind === 'discomfort') {
      return item.body.sessionId === refused.sessionId
        ? { ...item, body: { ...item.body, sessionId: null } }
        : item;
    }
    return item.sessionId === refused.sessionId ? { ...item, refused: true } : item;
  });
}
