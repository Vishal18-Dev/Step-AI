import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { PatientSearch } from '@/components/patient-search';
import { patientListQuery } from '@/lib/patient-list-query';
import { requireClinician, required, serverApi } from '@/lib/server-api';

export default async function CopyProgramPage({
  params,
  searchParams,
}: PageProps<'/patients/[patientId]/program/copy'>) {
  const me = await requireClinician();
  const { patientId } = await params;
  const query = patientListQuery(await searchParams);
  const page = required(await (await serverApi()).GET('/api/v1/patients', { params: { query } }));
  const others = page.items.filter((patient) => patient.id !== patientId);
  const t = await getTranslations('copyProgram');
  const patients = await getTranslations('patients');

  return (
    <DashboardPage signedInAs={me.name} title={t('title')}>
      <p>
        <Link href={`/patients/${patientId}/program`}>{t('back')}</Link>
      </p>
      <p>{t('help')}</p>
      <PatientSearch search={query.search ?? ''} />
      {others.length === 0 ? (
        <p>{patients('noneFound')}</p>
      ) : (
        <ul>
          {others.map((patient) => (
            <li key={patient.id}>
              <Link href={`/patients/${patientId}/program?fromPatient=${patient.id}`}>
                {patient.displayName}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {page.nextCursor && (
        <p>
          <Link
            href={{
              pathname: `/patients/${patientId}/program/copy`,
              query: { ...query, cursor: page.nextCursor },
            }}
          >
            {patients('next')}
          </Link>
        </p>
      )}
    </DashboardPage>
  );
}
