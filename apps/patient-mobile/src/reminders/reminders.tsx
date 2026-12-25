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
import { useTranslation } from 'react-i18next';
import { readUpcoming } from '@/offline/cache';
import { useOutbox } from '@/offline/outbox';
import { store } from '@/offline/store';
import {
  askPermission,
  cancelReminders,
  type Permission,
  readPermission,
  replaceReminders,
} from './notifications';
import { DEFAULT_SETTINGS, planReminders, type ReminderSettings } from './plan';

interface Reminders {
  settings: ReminderSettings;
  /** Null until the phone has been asked. */
  permission: Permission | null;
  change: (settings: ReminderSettings) => Promise<void>;
}

const RemindersContext = createContext<Reminders | null>(null);

export function useReminders(): Reminders {
  const reminders = use(RemindersContext);
  if (!reminders) throw new Error('useReminders must be used inside RemindersProvider');
  return reminders;
}

interface Props {
  patientId: string;
  /** The patient's time zone, which decides what day it is. */
  timezone: string;
}

/** Keeps the phone's reminders in step with the plan, the answers and what the patient asked for. */
export function RemindersProvider({ patientId, timezone, children }: PropsWithChildren<Props>) {
  const { t } = useTranslation();
  const { upToDate, syncs, upcomingAt } = useOutbox();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [permission, setPermission] = useState<Permission | null>(null);
  const lastPlan = useRef<Promise<void>>(Promise.resolve());
  const onPhone = useRef<string | null>(null);
  const key = `reminders:${patientId}`;

  useEffect(() => {
    void store
      .read(key)
      .then((saved) => (saved ? (JSON.parse(saved) as ReminderSettings) : DEFAULT_SETTINGS))
      .catch(() => DEFAULT_SETTINGS)
      .then(setSettings);
  }, [key]);

  // Also when the app comes back into view, because the phone's settings may have changed.
  useEffect(() => {
    void readPermission()
      .then(setPermission)
      .catch(() => undefined);
  }, [syncs]);

  useEffect(() => {
    if (!settings || permission !== 'granted') return;
    let isCurrent = true;
    // One plan at a time, or two of them could both end up on the phone.
    lastPlan.current = lastPlan.current
      .then(async () => {
        const days = await readUpcoming(patientId, timezone);
        if (!isCurrent) return;
        const plan = planReminders(
          days.map(({ day, savedAt }) => upToDate(day, savedAt)),
          settings,
          new Date(),
        );
        // Most changes, such as an answer in the middle of a session, leave the plan as it was.
        const wanted = JSON.stringify(plan);
        if (wanted === onPhone.current) return;
        onPhone.current = null;
        await replaceReminders(plan, (kind) => ({ title: t('appName'), body: t(`reminders.${kind}Text`) }));
        onPhone.current = wanted;
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [patientId, timezone, permission, settings, upToDate, upcomingAt, t]);

  // Signing out must not leave reminders behind, even if a plan was just being put on the phone.
  useEffect(
    () => () => {
      onPhone.current = null;
      void lastPlan.current.then(cancelReminders).catch(() => undefined);
    },
    [],
  );

  const change = useCallback(
    async (next: ReminderSettings) => {
      if (next.sessions || next.snacks) setPermission(await askPermission(t('reminders.title')));
      await store.write(key, JSON.stringify(next));
      setSettings(next);
    },
    [key, t],
  );

  const reminders = useMemo(
    () => ({ settings: settings ?? DEFAULT_SETTINGS, permission, change }),
    [settings, permission, change],
  );
  return <RemindersContext value={reminders}>{children}</RemindersContext>;
}
