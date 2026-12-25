import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';

export default async function PatientsPage({ searchParams }: PageProps<'/patients'>) {
  const me = await requireClinician();
  const { cursor } = await searchParams;
  const api = await serverApi();
  const page = required(
    await api.GET('/api/v1/patients', {
      params: { query: typeof cursor === 'string' ? { cursor } : {} },
    }),
  );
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
      {page.items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('name')}</th>
                <th scope="col">{t('timezone')}</th>
                <th scope="col">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((patient) => (
                <tr key={patient.id}>
                  <td>
                    <Link href={`/patients/${patient.id}`}>{patient.displayName}</Link>
                  </td>
                  <td>{patient.timezone}</td>
                  <td>{account(patient.account)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page.nextCursor && (
        <p>
          <Link href={{ pathname: '/patients', query: { cursor: page.nextCursor } }}>{t('next')}</Link>
        </p>
      )}
    </DashboardPage>
  );
}
