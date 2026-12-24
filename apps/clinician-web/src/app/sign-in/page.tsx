'use client';

import { useTranslations } from 'next-intl';
import { AuthForm, Field, textFrom } from '@/components/auth-form';
import { CardPage } from '@/components/card-page';
import { authClient } from '@/lib/auth-client';

export default function SignInPage() {
  const t = useTranslations('signIn');
  const common = useTranslations('common');

  async function signIn(form: FormData): Promise<string | null> {
    const { data, error } = await authClient.signIn.email({
      email: textFrom(form, 'email'),
      password: textFrom(form, 'password'),
    });
    if (error?.status === 401) return t('rejected');
    if (error?.status === 429) return t('tooManyAttempts');
    if (error) return common('failed');

    const needsCode = 'twoFactorRedirect' in data && data.twoFactorRedirect;
    window.location.assign(needsCode ? '/two-factor' : '/patients');
    return null;
  }

  return (
    <CardPage title={t('title')}>
      <AuthForm submitLabel={t('submit')} action={signIn}>
        <Field label={t('email')} name="email" type="email" autoComplete="username" />
        <Field label={t('password')} name="password" type="password" autoComplete="current-password" />
      </AuthForm>
    </CardPage>
  );
}
