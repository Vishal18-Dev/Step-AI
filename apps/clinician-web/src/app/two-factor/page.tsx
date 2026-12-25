'use client';

import { useTranslations } from 'next-intl';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { CardPage } from '@/components/card-page';
import { authClient } from '@/lib/auth-client';

export default function TwoFactorPage() {
  const t = useTranslations('twoFactor');

  async function verify(form: FormData): Promise<string | null> {
    const { error } = await authClient.twoFactor.verifyTotp({ code: textFrom(form, 'code').trim() });
    if (error) return t('rejected');
    window.location.assign('/patients');
    return null;
  }

  return (
    <CardPage title={t('title')}>
      <p>{t('help')}</p>
      <ActionForm submitLabel={t('submit')} action={verify}>
        <Field label={t('code')} name="code" inputMode="numeric" autoComplete="one-time-code" />
      </ActionForm>
    </CardPage>
  );
}
