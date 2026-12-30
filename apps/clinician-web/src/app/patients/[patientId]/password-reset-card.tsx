'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';
import { localMoment } from '@/lib/moment';

export function PasswordResetCard({ patientId }: { patientId: string }) {
  const t = useTranslations('patientReset');
  const common = useTranslations('common');
  const format = useFormatter();
  const [reset, setReset] = useState<{ code: string; expiresAt: string; email: string } | null>(null);

  async function create(): Promise<string | null> {
    const { data } = await browserApi.POST('/api/v1/patients/{patientId}/password-reset', {
      params: { path: { patientId } },
    });
    if (!data) return common('failed');
    setReset(data);
    return null;
  }

  return (
    <section className="panel">
      <h2>{t('title')}</h2>
      <p>{t('help')}</p>
      {reset ? (
        <>
          <p className="invitation-code" aria-label={t('code')}>
            {reset.code}
          </p>
          <p>
            {t('shownOnce', {
              date: format.dateTime(new Date(reset.expiresAt), localMoment()),
              email: reset.email,
            })}
          </p>
        </>
      ) : (
        <ActionForm submitLabel={t('create')} action={create} />
      )}
    </section>
  );
}
