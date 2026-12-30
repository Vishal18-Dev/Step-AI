'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { CardPage } from '@/components/card-page';
import { NewPasswordFields, newPasswordFrom } from '@/components/new-password';
import { authClient } from '@/lib/auth-client';
import { browserApi } from '@/lib/browser-api';

const neverChanges = () => () => undefined;

export default function JoinPage() {
  const t = useTranslations('join');
  const common = useTranslations('common');
  const newPassword = useTranslations('newPassword');
  const signIn = useTranslations('signIn');
  // The code is after the # of the link, which browsers never send to a server or write in its logs.
  const codeInLink = useSyncExternalStore(
    neverChanges,
    () => window.location.hash.slice(1),
    () => '',
  );

  async function join(form: FormData): Promise<string | null> {
    const password = newPasswordFrom(form);
    if (password === null) return newPassword('different');
    const email = textFrom(form, 'email').trim();
    const { data, error, response } = await browserApi.POST('/api/v1/staff-invitations/accept', {
      body: { code: textFrom(form, 'code'), email, password },
    });
    if (error?.error.code === 'EMAIL_IN_USE') return t('emailInUse');
    if (error?.error.code === 'CODE_INVALID') return t('invalid');
    if (response.status === 400) return t('emailInvalid');
    if (!data) return common('failed');

    // The account exists now, so if only this fails they can still sign in by hand.
    const signedIn = await authClient.signIn.email({ email, password });
    window.location.assign(signedIn.error ? '/sign-in' : '/two-factor/setup');
    return null;
  }

  return (
    <CardPage title={t('title')}>
      <p>{t('help')}</p>
      <ActionForm submitLabel={t('submit')} action={join}>
        <Field key={codeInLink} label={t('code')} name="code" defaultValue={codeInLink} maxLength={40} />
        <Field label={t('email')} name="email" type="email" autoComplete="username" maxLength={254} />
        <NewPasswordFields />
      </ActionForm>
      <p className="after-form">
        <Link href="/sign-in">{signIn('title')}</Link>
      </p>
    </CardPage>
  );
}
