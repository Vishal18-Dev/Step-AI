import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { ExerciseForm } from '../../exercise-form';

export default async function EditExercisePage({ params }: PageProps<'/exercises/[exerciseId]/edit'>) {
  const me = await requireClinician();
  const { exerciseId } = await params;
  const exercise = required(
    await (await serverApi()).GET('/api/v1/exercises/{exerciseId}', { params: { path: { exerciseId } } }),
  );
  const t = await getTranslations('exerciseForm');
  const current = exercise.draft ?? exercise.approved;
  return (
    <DashboardPage signedInAs={me.name} title={t('titleEdit')}>
      <p>
        <Link href={`/exercises/${exerciseId}`}>{current?.name}</Link>
      </p>
      {exercise.approved && <p>{t('editHelp')}</p>}
      <ExerciseForm exerciseId={exerciseId} current={current} />
    </DashboardPage>
  );
}
