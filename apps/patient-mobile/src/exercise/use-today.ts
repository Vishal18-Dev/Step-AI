import type { PerformedSession } from '@step-ai/contracts';
import { useCallback } from 'react';
import { fetchDay } from '@/api/exercise-api';
import { useLoaded } from './use-loaded';

/** Today's sessions, or those of the day given. */
export function useToday(patientId: string, day?: string) {
  const {
    data: today,
    setData,
    error,
    reload,
  } = useLoaded(useCallback(() => fetchDay(patientId, day), [patientId, day]));

  /** Shows what the server just confirmed, without asking for the whole day again. */
  const updatePerformed = useCallback(
    (performed: PerformedSession) => {
      setData(
        (current) =>
          current && {
            ...current,
            sessions: current.sessions.map((session) =>
              session.prescribed.id === performed.prescribedSessionId &&
              session.occurrence === performed.occurrence
                ? { ...session, performed }
                : session,
            ),
          },
      );
    },
    [setData],
  );

  return { today, error, reload, updatePerformed };
}
