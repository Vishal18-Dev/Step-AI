'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { CardPage } from '@/components/card-page';
import { NewPasswordFields, newPasswordFrom } from '@/components/new-password';
import { browserApi } from '@/lib/browser-api';

export default function ResetPasswordPage() {
  const t = useTranslations('resetPassword');
  const common = useTranslations('common');
  const newPassword = useTranslations('newPassword');
  const [done, setDone] = useState(false);

  async function reset(form: FormData): Promise<string | null> {
    const password = newPasswordFrom(form);
    if (password === null) return newPassword('different');
    const { data, error } = await browserApi.POST('/api/v1/password-resets/use', {
      body: { code: textFrom(form, 'code'), password },
    });
    if (error?.error.code === 'CODE_INVALID') return t('invalid');
    if (!data) return common('failed');
    setDone(true);
    return null;
  }

  return (
    <CardPage title={t('title')}>
      {done ? (
        <>
          <p role="status">{t('done')}</p>
          <p>{t('patients')}</p>
        </>
      ) : (
        <>
          <p>{t('help')}</p>
          <ActionForm submitLabel={t('submit')} action={reset}>
            <Field label={t('code')} name="code" maxLength={40} />
            <NewPasswordFields />
          </ActionForm>
        </>
      )}
      <p className="after-form">
        <Link href="/sign-in">{t('signIn')}</Link>
      </p>
    </CardPage>
  );
}
