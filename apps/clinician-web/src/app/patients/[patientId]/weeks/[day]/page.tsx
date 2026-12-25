import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { calendarDay } from '@/lib/calendar-day';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { SessionTable } from '../../session-table';

/** One week, day by day: what was planned, and what became of it. */
export default async function WeekPage({ params }: PageProps<'/patients/[patientId]/weeks/[day]'>) {
  const me = await requireClinician();
  const { patientId, day } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) notFound();
  const api = await serverApi();
  const path = { patientId };
  const [patient, progress] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path } }).then(required),
    api
      .GET('/api/v1/patients/{patientId}/progress', { params: { path, query: { weekOf: day } } })
      .then(required),
  ]);
  const t = await getTranslations();
  const format = await getFormatter();
  const days = progress.days.filter(({ items }) => items.length > 0);
  const recorded = days.flatMap(({ items }) => items.flatMap(({ performed }) => performed ?? []));
  const showDay = (date: string) => format.dateTime(calendarDay(date), calendarDay.format);

  return (
    <DashboardPage
      signedInAs={me.name}
      title={t('adherence.weekOf', { date: showDay(progress.days[0]?.date ?? day) })}
    >
      <p>
        <Link href={`/patients/${patientId}`}>{patient.displayName}</Link>
      </p>
      {days.length === 0 ? (
        <p>{t('adherence.none')}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('sessions.day')}</th>
                <th scope="col">{t('adherence.planned')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map(({ date, items }) => (
                <tr key={date}>
                  <td>{showDay(date)}</td>
                  <td>
                    <ul className="plain">
                      {items.map((item) => (
                        <li key={`${item.prescribedSessionId}:${item.occurrence}`}>
                          {t('adherence.item', {
                            name: item.kind === 'snack' ? `${item.name} ${item.occurrence}` : item.name,
                            status: t(`sessionStatus.${item.status}`),
                          })}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {recorded.length > 0 && (
        <section>
          <h2>{t('adherence.recorded')}</h2>
          <SessionTable sessions={recorded} timezone={patient.timezone} />
        </section>
      )}
    </DashboardPage>
  );
}
