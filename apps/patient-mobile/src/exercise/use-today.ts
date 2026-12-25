import type { PerformedSession } from '@step-ai/contracts';
import { useCallback } from 'react';
import { fetchToday } from '@/api/exercise-api';
import { useLoaded } from './use-loaded';

export function useToday(patientId: string) {
  const {
    data: today,
    setData,
    error,
    reload,
  } = useLoaded(useCallback(() => fetchToday(patientId), [patientId]));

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
