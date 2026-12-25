import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiFailure, ApiResult } from '@/api/client';
import { useOutbox } from '@/offline/outbox';
import { useSession } from '@/session/session';

/**
 * Something read from the server, read again whenever the screen comes back into view or something was
 * sent. `savedAt` is set while the server cannot be reached and the phone's own copy is shown.
 */
export function useLoaded<T>(fetcher: () => Promise<ApiResult<T>>) {
  const { signOut } = useSession();
  const { syncs } = useOutbox();
  const [loaded, setLoaded] = useState<{ data: T; savedAt?: string; askedAt: number } | null>(null);
  const [error, setError] = useState<ApiFailure['error'] | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    const askedAt = Date.now();
    const result = await fetcher();
    // A slow reply must not replace what a later request brought back.
    if (request !== latest.current) return;
    if ('data' in result) {
      setLoaded({ ...result, askedAt });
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
  }, [isFocused, reload, syncs]);

  return {
    data: loaded?.data ?? null,
    askedAt: loaded?.askedAt ?? 0,
    savedAt: loaded?.savedAt,
    error,
    reload,
  };
}
