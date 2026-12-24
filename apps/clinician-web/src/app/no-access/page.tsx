import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CardPage } from '@/components/card-page';
import { SignOutButton } from '@/components/sign-out-button';
import { requireSignedIn } from '@/lib/server-api';

export default async function NoAccessPage() {
  const me = await requireSignedIn();
  if (me.role === 'clinician') redirect('/patients');
  const t = await getTranslations('noAccess');
  return (
    <CardPage title={t('title')}>
      <p>{t(me.role)}</p>
      <SignOutButton />
    </CardPage>
  );
}
