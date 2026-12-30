'use client';

import type { TeamMember } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { browserApi } from '@/lib/browser-api';
import { localMoment } from '@/lib/moment';

export function MemberActions({ member }: { member: TeamMember }) {
  const t = useTranslations('team');
  const common = useTranslations('common');
  const format = useFormatter();
  const router = useRouter();
  const [reset, setReset] = useState<{ code: string; expiresAt: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const { name, clinicianId } = member;
  const params = { path: { clinicianId } };

  async function run(action: () => Promise<boolean>) {
    setWorking(true);
    setFailed(!(await action().catch(() => false)));
    setWorking(false);
  }

  const createReset = (lostAuthenticator: boolean) =>
    run(async () => {
      const { data } = await browserApi.POST('/api/v1/team/{clinicianId}/password-reset', {
        params,
        body: { lostAuthenticator },
      });
      if (data) setReset(data);
      return Boolean(data);
    });

  const setActive = (isActive: boolean) =>
    run(async () => {
      const { data } = await browserApi.POST('/api/v1/team/{clinicianId}/active', {
        params,
        body: { isActive },
      });
      setConfirming(false);
      setReset(null);
      router.refresh();
      return Boolean(data);
    });

  const button = (label: string, onClick: () => void) => (
    <button type="button" className="quiet" disabled={working} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <>
      {confirming ? (
        <>
          <p>{t('lockConfirm', { name, count: member.patientCount })}</p>
          <div className="actions">
            {button(t('lockYes'), () => void setActive(false))}
            {button(t('lockNo'), () => setConfirming(false))}
          </div>
        </>
      ) : (
        <div className="actions">
          {member.isActive ? (
            <>
              {button(t('resetPassword'), () => void createReset(false))}
              {button(t('resetBoth'), () => void createReset(true))}
              {button(t('lock'), () => setConfirming(true))}
            </>
          ) : (
            button(t('unlock'), () => void setActive(true))
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="error">
          {common('failed')}
        </p>
      )}
      {reset && (
        <div role="status">
          <p className="invitation-code" aria-label={t('codeFor', { name })}>
            {reset.code}
          </p>
          <p>
            {t('codeHelp', {
              name,
              date: format.dateTime(new Date(reset.expiresAt), localMoment()),
            })}
          </p>
        </div>
      )}
    </>
  );
}
