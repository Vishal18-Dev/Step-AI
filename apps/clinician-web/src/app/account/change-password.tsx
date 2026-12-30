'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { NewPasswordFields, newPasswordFrom } from '@/components/new-password';
import { authClient } from '@/lib/auth-client';

export function ChangePassword() {
  const t = useTranslations('accountPage');
  const common = useTranslations('common');
  const newPassword = useTranslations('newPassword');
  const [saved, setSaved] = useState(false);

  async function change(form: FormData): Promise<string | null> {
    const password = newPasswordFrom(form);
    if (password === null) return newPassword('different');
    const { error } = await authClient.changePassword({
      currentPassword: textFrom(form, 'currentPassword'),
      newPassword: password,
      revokeOtherSessions: true,
    });
    if (error?.code === 'INVALID_PASSWORD') return t('wrong');
    if (error?.status === 429) return t('tooManyAttempts');
    if (error) return common('failed');
    setSaved(true);
    return null;
  }

  return (
    <section className="panel">
      <h2>{t('changePassword')}</h2>
      {saved ? (
        <p role="status">{t('saved')}</p>
      ) : (
        <>
          <p>{t('help')}</p>
          <ActionForm submitLabel={t('submit')} action={change}>
            <Field
              label={t('current')}
              name="currentPassword"
              type="password"
              autoComplete="current-password"
            />
            <NewPasswordFields />
          </ActionForm>
        </>
      )}
    </section>
  );
}
