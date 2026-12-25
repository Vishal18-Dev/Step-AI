import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { ProgramBuilder } from './program-builder';

/**
 * Starts from the patient's current program. `fromVersion` starts from one of their earlier versions
 * instead, and `fromPatient` from another patient's current program.
 */
export default async function ProgramPage({
  params,
  searchParams,
}: PageProps<'/patients/[patientId]/program'>) {
  const me = await requireClinician();
  const { patientId } = await params;
  const { fromVersion, fromPatient } = await searchParams;
  const api = await serverApi();
  const currentProgramOf = async (id: string) =>
    required(await api.GET('/api/v1/patients/{patientId}/program', { params: { path: { patientId: id } } }))
      .program;

  const [patient, current, choices] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path: { patientId } } }).then(required),
    currentProgramOf(patientId),
    api.GET('/api/v1/exercises/prescribable').then(required),
  ]);

  let startFrom = current;
  if (typeof fromVersion === 'string') {
    startFrom = required(
      await api.GET('/api/v1/patients/{patientId}/program/versions/{versionId}', {
        params: { path: { patientId, versionId: fromVersion } },
      }),
    );
  } else if (typeof fromPatient === 'string') {
    startFrom = await currentProgramOf(fromPatient);
  }
  const t = await getTranslations('builder');

  return (
    <DashboardPage signedInAs={me.name} title={current ? t('titleChange') : t('titleNew')}>
      <p>
        <Link href={`/patients/${patientId}`}>{patient.displayName}</Link>
      </p>
      {current && <p>{t('changeHelp')}</p>}
      <p>
        <Link href={`/patients/${patientId}/program/copy`}>{t('copyFromPatient')}</Link>
      </p>
      {choices.items.length === 0 ? (
        <p>{t('noExercises')}</p>
      ) : (
        <ProgramBuilder
          key={`${startFrom?.versionId}`}
          patientId={patientId}
          patientName={patient.displayName}
          currentVersionId={current?.versionId ?? null}
          startFrom={startFrom}
          keepStart={typeof fromPatient !== 'string'}
          choices={choices.items}
        />
      )}
    </DashboardPage>
  );
}
