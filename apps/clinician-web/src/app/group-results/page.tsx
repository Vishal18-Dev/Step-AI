import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician } from '@/lib/server-api';
import { GroupResults } from './group-results';

export default async function GroupResultsPage() {
  const me = await requireClinician();
  const t = await getTranslations('groupResults');
  return (
    <DashboardPage me={me} title={t('title')}>
      <GroupResults />
    </DashboardPage>
  );
}
