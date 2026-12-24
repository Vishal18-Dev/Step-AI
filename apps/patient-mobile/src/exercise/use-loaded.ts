import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiFailure, ApiResult } from '@/api/client';
import { useSession } from '@/session/session';

/** Something read from the server, read again whenever the screen comes back into view. */
export function useLoaded<T>(fetcher: () => Promise<ApiResult<T>>) {
  const { signOut } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiFailure['error'] | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    const result = await fetcher();
    // A slow reply must not replace what a later request brought back.
    if (request !== latest.current) return;
    if ('data' in result) {
      setData(result.data);
      setError(null);
    } else if (result.error === 'signedOut') {
      await signOut();
    } else {
      setError(result.error);
    }
  }, [fetcher, signOut]);

  // Not useFocusEffect: it does not run for the screen that appears right after signing in.
  const isFocused = useIsFocused();
  useEffect(() => {
    if (isFocused) void reload();
  }, [isFocused, reload]);

  return { data, setData, error, reload };
}
