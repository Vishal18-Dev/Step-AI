import type { VisitSummaryLine } from '@step-ai/contracts';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { calendarDay } from '@/lib/calendar-day';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { FlagButton } from './flag-button';

const PERIODS = [14, 28, 84];

export default async function VisitPage({ params, searchParams }: PageProps<'/patients/[patientId]/visit'>) {
  const me = await requireClinician();
  const path = { patientId: (await params).patientId };
  const asked = Number((await searchParams).days);
  const days = PERIODS.includes(asked) ? asked : 14;
  const api = await serverApi();
  const [patient, summary] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path } }).then(required),
    api
      .GET('/api/v1/patients/{patientId}/visit-summary', { params: { path, query: { days } } })
      .then(required),
  ]);
  const t = await getTranslations('visit');
  const status = await getTranslations('sessionStatus');
  const format = await getFormatter();
  const day = (date: string) => format.dateTime(calendarDay(date), calendarDay.format);
  const sentence = ({ line, value, compare }: VisitSummaryLine) =>
    line === 'strength' && compare !== null
      ? t('line.strengthCompared', { value, compare })
      : t(`line.${line}`, { value, compare: compare ?? 0 });

  return (
    <DashboardPage me={me} title={t('title', { name: patient.displayName })}>
      <p>
        <Link href={`/patients/${patient.id}`}>{t('back', { name: patient.displayName })}</Link>
      </p>
      <div className="actions">
        {PERIODS.map((count) => (
          <Link
            key={count}
            className={count === days ? 'button' : 'button quiet'}
            aria-current={count === days ? 'page' : undefined}
            href={{ query: { days: count } }}
          >
            {t('last', { count })}
          </Link>
        ))}
      </div>
      <p>{t('period', { from: day(summary.from), to: day(summary.to) })}</p>
      <p className="help">{t('help')}</p>
      <div className="panel rows after-panel">
        {summary.lines.map((line) => (
          <article key={line.line}>
            <div>
              <strong>{sentence(line)}</strong>
              {line.records.length > 0 && (
                <details>
                  <summary aria-label={t('recordsNamed', { line: sentence(line) })}>{t('records')}</summary>
                  <ul>
                    {line.records.map((record, index) => (
                      <li key={index}>
                        {day(record.on)}:{' '}
                        {line.line === 'strength'
                          ? t('stands', { count: record.what })
                          : [record.what, record.status && status(record.status)].filter(Boolean).join(', ')}
                        {record.note && <> {t('quoted', { comment: record.note })}</>}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            {line.isFlagged ? (
              <p className="warning">{t('flagged')}</p>
            ) : (
              <FlagButton patientId={patient.id} line={line.line} />
            )}
          </article>
        ))}
      </div>
      <p className="help after-panel">{t('aiNote')}</p>
    </DashboardPage>
  );
}
