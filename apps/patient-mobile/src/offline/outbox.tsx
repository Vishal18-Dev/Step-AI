import type { PerformedSession, Today } from '@step-ai/contracts';
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import type { ApiResult } from '@/api/client';
import { fetchUpcoming, recordExercise, startSession, submitSession } from '@/api/exercise-api';
import { fetchProgram, reportDiscomfort } from '@/api/patient-api';
import { useSession } from '@/session/session';
import { keepPerformed, withPerformed } from './cache';
import { type Change, type OutboxItem, withChanges, withRefusal } from './changes';
import { store } from './store';

const RETRY_MS = 30_000;

interface Outbox {
  /** Not sent yet, oldest first. */
  waiting: OutboxItem[];
  refused: OutboxItem[];
  /** The last attempt did not reach the server. More attempts follow by themselves. */
  isStuck: boolean;
  /** Changes whenever the server may have something new to say. */
  syncs: number;
  /** Changes when the phone's copy of the coming days was renewed. */
  upcomingAt: number;
  /** Resolves once the change is safely on the phone. Sending it goes on in the background. */
  add: (change: Change) => Promise<void>;
  sendNow: () => void;
  dismissRefused: () => Promise<void>;
  /** The day with everything the patient did since `askedAt`, when the server was asked for it. */
  upToDate: (day: Today, askedAt: number) => Today;
}

const OutboxContext = createContext<Outbox | null>(null);

export function useOutbox(): Outbox {
  const outbox = use(OutboxContext);
  if (!outbox) throw new Error('useOutbox must be used inside OutboxProvider');
  return outbox;
}

function send(patientId: string, item: OutboxItem): Promise<ApiResult<unknown>> {
  switch (item.kind) {
    case 'start':
      return startSession(patientId, item.body);
    case 'record':
      return recordExercise(patientId, item.sessionId, item.body);
    case 'submit':
      return submitSession(patientId, item.sessionId, item.body);
    case 'discomfort':
      return reportDiscomfort(patientId, item.body);
  }
}

/** Trying the same thing again cannot help, because the server understood it and said no. */
const isRefusal = (result: ApiResult<unknown>) =>
  'error' in result &&
  (result.error === 'refused' ||
    (result.error === 'failed' && [400, 403, 404, 413, 422].includes(result.status ?? 0)));

/**
 * Everything a patient records goes through here. It is stored on the phone first and then sent, one
 * at a time and in order, until the server has confirmed it. It outlives signing out, and is only
 * ever sent for the patient who recorded it.
 */
export function OutboxProvider({ patientId, children }: PropsWithChildren<{ patientId: string }>) {
  const { signOut } = useSession();
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [confirmed, setConfirmed] = useState<{ performed: PerformedSession; at: number }[]>([]);
  const [isStuck, setIsStuck] = useState(false);
  const [syncs, setSyncs] = useState(0);
  const [upcomingAt, setUpcomingAt] = useState(0);
  /** Null until read from the phone, so that nothing can overwrite what an earlier run left behind. */
  const current = useRef<OutboxItem[] | null>(null);
  const lastUpdate = useRef<Promise<void>>(Promise.resolve());
  const isSending = useRef(false);
  const isMounted = useRef(true);
  const key = `outbox:${patientId}`;

  /** One at a time, so that adding and removing at the same moment cannot lose anything. */
  const update = useCallback(
    (change: (items: OutboxItem[]) => OutboxItem[]) => {
      const next = lastUpdate.current.then(async () => {
        const saved = current.current ?? (JSON.parse((await store.read(key)) ?? '[]') as OutboxItem[]);
        const changed = change(saved);
        if (changed !== saved) await store.write(key, JSON.stringify(changed));
        current.current = changed;
        setItems(changed);
      });
      lastUpdate.current = next.catch(() => undefined);
      return next;
    },
    [key],
  );

  const sendAll = useCallback(async () => {
    if (isSending.current) return;
    isSending.current = true;
    let hasSent = false;
    try {
      for (;;) {
        await lastUpdate.current;
        const item = current.current?.find(({ refused }) => !refused);
        if (!item || !isMounted.current) break;
        const result = await send(patientId, item);
        if (!isMounted.current) break;
        if ('data' in result) {
          if (item.kind !== 'discomfort') {
            const performed = result.data as PerformedSession;
            setConfirmed((all) => [
              ...all.filter((one) => one.performed.id !== performed.id),
              { performed, at: Date.now() },
            ]);
            await keepPerformed(patientId, performed);
          }
          await update((all) => all.filter(({ id }) => id !== item.id));
        } else if (isRefusal(result)) {
          await update((all) => withRefusal(all, item));
        } else if (result.error === 'signedOut') {
          await signOut();
          return;
        } else {
          setIsStuck(true);
          return;
        }
        hasSent = true;
      }
      setIsStuck(false);
    } catch {
      // The phone could not store the outcome. What is left is sent again, which is harmless.
      setIsStuck(true);
    } finally {
      isSending.current = false;
      if (hasSent) setSyncs((count) => count + 1);
    }
  }, [patientId, signOut, update]);

  const add = useCallback(
    async (change: Change) => {
      await update((all) => [...all, change]);
      void sendAll();
    },
    [sendAll, update],
  );

  // Reads what an earlier run of the app left behind, then prepares for the next time offline.
  useEffect(() => {
    isMounted.current = true;
    void update((all) => all).catch(() => undefined);
    const refresh = () => {
      void sendAll();
      void fetchUpcoming(patientId).then((result) => {
        if ('data' in result) setUpcomingAt(Date.now());
      });
      void fetchProgram(patientId);
    };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      refresh();
      setSyncs((count) => count + 1);
    });
    return () => {
      isMounted.current = false;
      subscription.remove();
    };
  }, [patientId, sendAll, update]);

  useEffect(() => {
    if (!isStuck) return;
    const timer = setInterval(() => void sendAll(), RETRY_MS);
    return () => clearInterval(timer);
  }, [isStuck, sendAll]);

  const outbox = useMemo(
    (): Outbox => ({
      waiting: items.filter(({ refused }) => !refused),
      refused: items.filter(({ refused }) => refused),
      isStuck,
      syncs,
      upcomingAt,
      add,
      sendNow: () => void sendAll(),
      dismissRefused: () => update((all) => all.filter(({ refused }) => !refused)),
      upToDate: (day, askedAt) =>
        withChanges(
          confirmed
            .filter(({ at }) => at >= askedAt)
            .reduce((result, { performed }) => withPerformed(result, performed), day),
          items,
        ),
    }),
    [items, confirmed, isStuck, syncs, upcomingAt, add, sendAll, update],
  );
  return <OutboxContext value={outbox}>{children}</OutboxContext>;
}
