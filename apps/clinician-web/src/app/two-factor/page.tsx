'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { CardPage } from '@/components/card-page';
import { authClient } from '@/lib/auth-client';

export default function TwoFactorPage() {
  const t = useTranslations('twoFactor');

  const [usesBackup, setUsesBackup] = useState(false);

  async function verify(form: FormData): Promise<string | null> {
    const code = textFrom(form, 'code').trim();
    const { error } = usesBackup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    if (error) return t(usesBackup ? 'backupRejected' : 'rejected');
    window.location.assign('/patients');
    return null;
  }

  return (
    <CardPage title={t('title')}>
      <p>{t(usesBackup ? 'backupHelp' : 'help')}</p>
      <ActionForm key={usesBackup ? 'backup' : 'app'} submitLabel={t('submit')} action={verify}>
        {usesBackup ? (
          <Field label={t('backupCode')} name="code" />
        ) : (
          <Field label={t('code')} name="code" inputMode="numeric" autoComplete="one-time-code" />
        )}
      </ActionForm>
      <p className="after-form">
        <button type="button" className="quiet" onClick={() => setUsesBackup(!usesBackup)}>
          {t(usesBackup ? 'useApp' : 'useBackup')}
        </button>
      </p>
      <p>{t('lost')}</p>
    </CardPage>
  );
}
