import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CardPage } from '@/components/card-page';
import { requireSignedIn } from '@/lib/server-api';
import { SetupSteps } from './setup-steps';

export default async function TwoFactorSetupPage() {
  const me = await requireSignedIn();
  if (!me.twoFactorSetupRequired) redirect('/patients');
  const t = await getTranslations('twoFactorSetup');
  return (
    <CardPage title={t('title')}>
      <SetupSteps />
    </CardPage>
  );
}
