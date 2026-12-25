import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { ProgramForm } from './program-form';

export default async function ProgramPage({ params }: PageProps<'/patients/[patientId]/program'>) {
  const me = await requireClinician();
  const path = { patientId: (await params).patientId };
  const api = await serverApi();
  const [patient, { program }, exercises] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/program', { params: { path } }).then(required),
    api.GET('/api/v1/exercises/prescribable').then(required),
  ]);
  const t = await getTranslations('programForm');

  return (
    <DashboardPage signedInAs={me.name} title={program ? t('titleChange') : t('titleNew')}>
      <p>
        <Link href={`/patients/${patient.id}`}>{patient.displayName}</Link>
      </p>
      {program && <p>{t('changeHelp')}</p>}
      {exercises.items.length === 0 ? (
        <p>{t('noExercises')}</p>
      ) : (
        <ProgramForm patientId={patient.id} current={program} exercises={exercises.items} />
      )}
    </DashboardPage>
  );
}
