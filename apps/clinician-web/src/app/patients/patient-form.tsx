'use client';

import type { Patient } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

interface Props {
  timezones: string[];
  /** Given when correcting a patient instead of adding one. */
  patient?: Patient;
}

export function PatientForm({ timezones, patient }: Props) {
  const t = useTranslations('patientForm');
  const common = useTranslations('common');
  const router = useRouter();
  const timezone = useRef<HTMLSelectElement>(null);

  // The clinician's own timezone is the likeliest one, and only the browser knows it.
  useEffect(() => {
    if (timezone.current && !patient)
      timezone.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }, [patient]);

  async function save(form: FormData): Promise<string | null> {
    const body = { displayName: textFrom(form, 'displayName'), timezone: textFrom(form, 'timezone') };
    const { data } = patient
      ? await browserApi.POST('/api/v1/patients/{patientId}/details', {
          params: { path: { patientId: patient.id } },
          body,
        })
      : await browserApi.POST('/api/v1/patients', { body });
    if (!data) return common('failed');
    router.push(`/patients/${data.id}`);
    router.refresh();
    return null;
  }

  return (
    <ActionForm submitLabel={t(patient ? 'save' : 'add')} action={save}>
      <Field label={t('name')} name="displayName" maxLength={120} defaultValue={patient?.displayName} />
      <label>
        {t('timezone')}
        <span className="help">{t('timezoneHelp')}</span>
        <select name="timezone" ref={timezone} defaultValue={patient?.timezone} required>
          {timezones.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
    </ActionForm>
  );
}
