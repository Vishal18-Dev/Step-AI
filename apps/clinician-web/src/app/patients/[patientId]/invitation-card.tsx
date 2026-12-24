'use client';

import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

interface Props {
  patientId: string;
  hasOpenInvitation: boolean;
}

export function InvitationCard({ patientId, hasOpenInvitation }: Props) {
  const t = useTranslations('invitation');
  const common = useTranslations('common');
  const format = useFormatter();
  const router = useRouter();
  const [invitation, setInvitation] = useState<{ code: string; expiresAt: string } | null>(null);

  async function create(): Promise<string | null> {
    const { data } = await browserApi.POST('/api/v1/patients/{patientId}/invitation', {
      params: { path: { patientId } },
    });
    if (!data) return common('failed');
    setInvitation(data);
    router.refresh();
    return null;
  }

  return (
    <section className="panel">
      <h2>{t('title')}</h2>
      <p>{t('help')}</p>
      {invitation ? (
        <>
          <p className="invitation-code" aria-label={t('code')}>
            {invitation.code}
          </p>
          <p>
            {t('shownOnce', {
              date: format.dateTime(new Date(invitation.expiresAt), { dateStyle: 'medium' }),
            })}
          </p>
        </>
      ) : (
        <>
          {hasOpenInvitation && <p>{t('replaceHelp')}</p>}
          <ActionForm submitLabel={hasOpenInvitation ? t('replace') : t('create')} action={create} />
        </>
      )}
    </section>
  );
}
