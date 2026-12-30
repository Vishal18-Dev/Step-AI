import type { TodayListEntry } from '@step-ai/contracts';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { FollowUpButtons } from './follow-up-buttons';

export default async function TodayPage() {
  const me = await requireClinician();
  const { items, othersCount } = required(await (await serverApi()).GET('/api/v1/today-list'));
  const t = await getTranslations('todayList');
  return (
    <DashboardPage me={me} title={t('title')}>
      {items.length === 0 ? (
        <p>{t('nobody')}</p>
      ) : (
        <div className="stack">
          {items.map((entry) => (
            <Entry key={entry.patientId} entry={entry} />
          ))}
          <p className="help">{t('daysHelp')}</p>
        </div>
      )}
      <p>{t('others', { count: othersCount })}</p>
      <details>
        <summary>{t('why')}</summary>
        <p>{t('whyBody')}</p>
      </details>
    </DashboardPage>
  );
}

function Entry({ entry }: { entry: TodayListEntry }) {
  const t = useTranslations('todayList');
  const count = (state: string) => entry.days.filter((day) => day.state === state).length;
  return (
    <article className="panel" aria-label={entry.displayName}>
      <h2>
        <Link href={`/patients/${entry.patientId}`}>{entry.displayName}</Link>
      </h2>
      <ul className="tags">
        {entry.reports.map(({ id, options }) => (
          <li key={id} className="tag urgent">
            {options.length > 0 ? t('discomfort', { options: options.join(', ') }) : t('discomfortUnnamed')}
          </li>
        ))}
        {entry.missedInARow > 0 && (
          <li className="tag waiting">{t('missed', { count: entry.missedInARow })}</li>
        )}
        {entry.questionsWaiting > 0 && (
          <li className="tag">{t('questions', { count: entry.questionsWaiting })}</li>
        )}
      </ul>
      <div
        className="days"
        role="img"
        aria-label={t('daysLabel', {
          completed: count('completed'),
          partly: count('partly'),
          skipped: count('skipped'),
          missed: count('missed'),
        })}
      >
        {entry.days.map(({ date, state }) => (
          <i key={date} className={state} />
        ))}
      </div>
      <div className="actions">
        <FollowUpButtons
          patientId={entry.patientId}
          reportIds={entry.reports.map(({ id }) => id)}
          hasMissed={entry.missedInARow > 0}
        />
        {entry.questionsWaiting > 0 && (
          <Link className="button" href="/questions">
            {t('reply')}
          </Link>
        )}
        <Link className="button quiet" href={`/patients/${entry.patientId}/visit`}>
          {t('visit')}
        </Link>
      </div>
    </article>
  );
}
