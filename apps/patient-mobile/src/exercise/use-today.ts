import { useCallback, useMemo } from 'react';
import { fetchDay } from '@/api/exercise-api';
import { useOutbox } from '@/offline/outbox';
import { useSetup } from '@/session/setup';
import { useLoaded } from './use-loaded';

/** Today's sessions, or those of the day given, including what is still waiting to be sent. */
export function useToday(patientId: string, day?: string) {
  const { state } = useSetup();
  const { upToDate } = useOutbox();
  const timezone = state.status === 'ready' ? state.onboarding.timezone : 'UTC';
  const { data, askedAt, ...rest } = useLoaded(
    useCallback(() => fetchDay(patientId, timezone, day), [patientId, timezone, day]),
  );
  const today = useMemo(() => data && upToDate(data, askedAt), [data, askedAt, upToDate]);
  return { today, ...rest };
}
