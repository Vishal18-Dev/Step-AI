'use client';

import { useFormatter } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { localMoment } from '@/lib/moment';

const never = () => () => undefined;

/** A moment on the reader's own clock, which only their browser knows. Empty until it has loaded. */
export function LocalTime({ at }: { at: string }) {
  const format = useFormatter();
  const text = useSyncExternalStore(
    never,
    () => format.dateTime(new Date(at), localMoment()),
    () => '',
  );
  return <time dateTime={at}>{text}</time>;
}
