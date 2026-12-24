import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician } from '@/lib/server-api';
import { ExerciseForm } from '../exercise-form';

export default async function NewExercisePage() {
  const me = await requireClinician();
  const t = await getTranslations('exerciseForm');
  return (
    <DashboardPage signedInAs={me.name} title={t('titleNew')}>
      <ExerciseForm exerciseId={null} current={null} />
    </DashboardPage>
  );
}
