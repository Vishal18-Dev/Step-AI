import type { PerformedSession, Today } from '@step-ai/contracts';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ApiFailure } from '@/api/client';
import { fetchToday } from '@/api/exercise-api';
import { useSession } from '@/session/session';

/** Today's sessions, read again whenever the screen comes back into view. */
export function useToday(patientId: string) {
  const { signOut } = useSession();
  const [today, setToday] = useState<Today | null>(null);
  const [error, setError] = useState<ApiFailure['error'] | null>(null);

  const reload = useCallback(async () => {
    const result = await fetchToday(patientId);
    if ('data' in result) {
      setToday(result.data);
      setError(null);
    } else if (result.error === 'signedOut') {
      await signOut();
    } else {
      setError(result.error);
    }
  }, [patientId, signOut]);

  // Not useFocusEffect: it does not run for the screen that appears right after signing in.
  const isFocused = useIsFocused();
  useEffect(() => {
    if (isFocused) void reload();
  }, [isFocused, reload]);

  /** Shows what the server just confirmed, without asking for the whole day again. */
  const updatePerformed = useCallback((performed: PerformedSession) => {
    setToday(
      (current) =>
        current && {
          ...current,
          sessions: current.sessions.map((session) =>
            session.prescribed.id === performed.prescribedSessionId ? { ...session, performed } : session,
          ),
        },
    );
  }, []);

  return { today, error, reload, updatePerformed };
}
