'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function NewPatientForm({ timezones }: { timezones: string[] }) {
  const t = useTranslations('newPatient');
  const common = useTranslations('common');
  const router = useRouter();
  const timezone = useRef<HTMLSelectElement>(null);

  // The clinician's own timezone is the likeliest one, and only the browser knows it.
  useEffect(() => {
    if (timezone.current) timezone.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }, []);

  async function create(form: FormData): Promise<string | null> {
    const { data } = await browserApi.POST('/api/v1/patients', {
      body: { displayName: textFrom(form, 'displayName'), timezone: textFrom(form, 'timezone') },
    });
    if (!data) return common('failed');
    router.push(`/patients/${data.id}`);
    return null;
  }

  return (
    <ActionForm submitLabel={t('submit')} action={create}>
      <Field label={t('name')} name="displayName" maxLength={120} />
      <label>
        {t('timezone')}
        <span className="help">{t('timezoneHelp')}</span>
        <select name="timezone" ref={timezone} required>
          {timezones.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
    </ActionForm>
  );
}
