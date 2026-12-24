import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { PatientSearch } from '@/components/patient-search';
import { TallyText } from '@/components/tally-text';
import { patientListQuery } from '@/lib/patient-list-query';
import { requireClinician, required, serverApi } from '@/lib/server-api';

export default async function PatientsPage({ searchParams }: PageProps<'/patients'>) {
  const me = await requireClinician();
  const query = patientListQuery(await searchParams);
  const api = await serverApi();
  const page = required(await api.GET('/api/v1/patient-overview', { params: { query } }));
  const t = await getTranslations('patients');
  const account = await getTranslations('account');

  return (
    <DashboardPage
      signedInAs={me.name}
      title={t('title')}
      action={
        <Link className="button" href="/patients/new">
          {t('add')}
        </Link>
      }
    >
      <PatientSearch search={query.search ?? ''} />
      {page.items.length === 0 ? (
        <p>{query.search ? t('noneFound') : t('empty')}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('name')}</th>
                <th scope="col">{t('lastSevenDays')}</th>
                <th scope="col">{t('discomfort')}</th>
                <th scope="col">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((patient) => (
                <tr key={patient.id}>
                  <td>
                    <Link href={`/patients/${patient.id}`}>{patient.displayName}</Link>
                  </td>
                  <td>
                    <TallyText tally={patient.lastSevenDays} />
                  </td>
                  <td>
                    {patient.unreviewedReports > 0 && (
                      <strong>{t('toReview', { count: patient.unreviewedReports })}</strong>
                    )}
                  </td>
                  <td>{account(patient.account)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page.nextCursor && (
        <p>
          <Link href={{ pathname: '/patients', query: { ...query, cursor: page.nextCursor } }}>
            {t('next')}
          </Link>
        </p>
      )}
    </DashboardPage>
  );
}
