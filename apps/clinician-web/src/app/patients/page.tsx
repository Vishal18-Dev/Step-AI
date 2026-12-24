import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { SignOutButton } from '@/components/sign-out-button';
import { requireClinician, serverApi } from '@/lib/server-api';

export default async function PatientsPage({ searchParams }: PageProps<'/patients'>) {
  const me = await requireClinician();
  const { cursor } = await searchParams;
  const { data, response } = await (
    await serverApi()
  ).GET('/api/v1/patients', {
    params: { query: typeof cursor === 'string' ? { cursor } : {} },
  });
  if (!data) throw new Error(`Could not load patients (${response.status})`);

  const t = await getTranslations('patients');
  const app = await getTranslations('app');

  return (
    <>
      <header className="top">
        <p>
          <strong>{app('name')}</strong> · {me.name}
        </p>
        <SignOutButton />
      </header>
      <main className="content">
        <h1>{t('title')}</h1>
        {data.items.length === 0 ? (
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
                {data.items.map((patient) => (
                  <tr key={patient.id}>
                    <td>{patient.displayName}</td>
                    <td>{patient.timezone}</td>
                    <td>{patient.activated ? t('activated') : t('notActivated')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.nextCursor && (
          <p>
            <Link href={{ pathname: '/patients', query: { cursor: data.nextCursor } }}>{t('next')}</Link>
          </p>
        )}
      </main>
    </>
  );
}
