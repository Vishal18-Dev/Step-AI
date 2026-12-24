import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { ProgramSummary } from '../../../program-summary';

export default async function ProgramVersionPage({
  params,
}: PageProps<'/patients/[patientId]/program/versions/[versionId]'>) {
  const me = await requireClinician();
  const path = await params;
  const program = required(
    await (
      await serverApi()
    ).GET('/api/v1/patients/{patientId}/program/versions/{versionId}', {
      params: { path },
    }),
  );
  const t = await getTranslations('programHistory');
  return (
    <DashboardPage
      signedInAs={me.name}
      title={t('versionTitle', { number: program.versionNumber })}
      action={
        <Link className="button" href={`/patients/${path.patientId}/program?fromVersion=${path.versionId}`}>
          {t('startFromThis')}
        </Link>
      }
    >
      <p>
        <Link href={`/patients/${path.patientId}`}>{t('back')}</Link>
      </p>
      <ProgramSummary program={program} />
    </DashboardPage>
  );
}
