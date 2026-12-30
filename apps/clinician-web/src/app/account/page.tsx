import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician } from '@/lib/server-api';
import { ChangePassword } from './change-password';

export default async function AccountPage() {
  const me = await requireClinician();
  const t = await getTranslations('accountPage');
  return (
    <DashboardPage me={me} title={t('title')}>
      <ChangePassword />
    </DashboardPage>
  );
}
