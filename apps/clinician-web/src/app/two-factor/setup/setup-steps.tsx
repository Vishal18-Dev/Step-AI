'use client';

import { useTranslations } from 'next-intl';
import { toDataURL } from 'qrcode';
import { useState } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { authClient } from '@/lib/auth-client';

interface Enrolment {
  qrCode: string;
  key: string;
  backupCodes: string[];
}

export function SetupSteps() {
  const t = useTranslations('twoFactorSetup');
  const code = useTranslations('twoFactor');
  const common = useTranslations('common');
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);

  async function begin(form: FormData): Promise<string | null> {
    const { data, error } = await authClient.twoFactor.enable({
      password: textFrom(form, 'password'),
      method: 'totp',
    });
    if (error?.status === 400) return t('passwordRejected');
    if (error || data.method !== 'totp') return common('failed');
    setEnrolment({
      // Drawn in the browser, so the secret is never sent to another service.
      qrCode: await toDataURL(data.totpURI, { width: 200, margin: 1 }),
      key: new URL(data.totpURI).searchParams.get('secret') ?? '',
      backupCodes: data.backupCodes,
    });
    return null;
  }

  async function finish(form: FormData): Promise<string | null> {
    const { error } = await authClient.twoFactor.verifyTotp({ code: textFrom(form, 'code').trim() });
    if (error) return code('rejected');
    window.location.assign('/patients');
    return null;
  }

  if (!enrolment) {
    return (
      <>
        <p>{t('help')}</p>
        <ActionForm key="begin" submitLabel={t('begin')} action={begin}>
          <Field label={t('password')} name="password" type="password" autoComplete="current-password" />
        </ActionForm>
      </>
    );
  }

  return (
    <>
      <p>{t('scan')}</p>
      <img src={enrolment.qrCode} width={200} height={200} alt={t('qrAlt')} />
      <p>
        {t('manualKey')} <code>{enrolment.key}</code>
      </p>
      <h2>{t('backupTitle')}</h2>
      <p>{t('backupHelp')}</p>
      <ul className="codes">
        {enrolment.backupCodes.map((backupCode) => (
          <li key={backupCode}>
            <code>{backupCode}</code>
          </li>
        ))}
      </ul>
      <ActionForm key="finish" submitLabel={t('finish')} action={finish}>
        <Field label={code('code')} name="code" inputMode="numeric" autoComplete="one-time-code" />
      </ActionForm>
    </>
  );
}
