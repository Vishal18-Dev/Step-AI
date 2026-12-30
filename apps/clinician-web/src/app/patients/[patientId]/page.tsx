import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { TallyText } from '@/components/tally-text';
import { calendarDay } from '@/lib/calendar-day';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { InvitationCard } from './invitation-card';
import { PasswordResetCard } from './password-reset-card';
import { ProgramSummary } from './program-summary';
import { ReviewReportButton } from './review-report-button';
import { SessionTable } from './session-table';

export default async function PatientPage({ params }: PageProps<'/patients/[patientId]'>) {
  const me = await requireClinician();
  const path = { patientId: (await params).patientId };
  const api = await serverApi();
  const [patient, { program }, history, sessions, discomfort, adherence] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/program', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/program/versions', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/sessions', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/discomfort-reports', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/adherence', { params: { path } }).then(required),
  ]);

  const t = await getTranslations();
  const format = await getFormatter();

  return (
    <DashboardPage me={me} title={patient.displayName}>
      <p>
        <Link href="/patients">{t('patient.back')}</Link>
      </p>
      <p>
        {t('patient.timezone')}: {patient.timezone}
        <br />
        {t('patient.account')}: {t(`account.${patient.account}`)}
        <br />
        <Link href={`/patients/${patient.id}/edit`}>{t('patient.edit')}</Link>
      </p>

      <nav className="actions" aria-label={t('patient.sections')}>
        <Link className="button quiet" href={`/patients/${patient.id}/visit`}>
          {t('patient.visit')}
        </Link>
        <Link className="button quiet" href={`/patients/${patient.id}/progress`}>
          {t('patient.progress')}
        </Link>
      </nav>

      {patient.account !== 'active' && (
        <InvitationCard patientId={patient.id} hasOpenInvitation={patient.account === 'invited'} />
      )}

      <section>
        <div className="title-row">
          <h2>{t('program.title')}</h2>
          <Link className="button" href={`/patients/${patient.id}/program`}>
            {program ? t('program.change') : t('program.write')}
          </Link>
        </div>
        {program ? <ProgramSummary program={program} /> : <p>{t('program.none')}</p>}
        {history.items.length > 1 && (
          <>
            <h3 className="after-panel">{t('programHistory.title')}</h3>
            <ul>
              {history.items
                .filter((version) => !version.current)
                .map((version) => (
                  <li key={version.versionId}>
                    <Link href={`/patients/${patient.id}/program/versions/${version.versionId}`}>
                      {t('programHistory.version', { number: version.versionNumber, name: version.name })}
                    </Link>{' '}
                    <span className="help">
                      {t('programHistory.published', {
                        name: version.publishedBy,
                        date: format.dateTime(new Date(version.publishedAt), { dateStyle: 'medium' }),
                      })}
                    </span>
                  </li>
                ))}
            </ul>
          </>
        )}
      </section>

      <section>
        <h2>{t('discomfort.title')}</h2>
        {discomfort.items.length === 0 ? (
          <p>{t('discomfort.none')}</p>
        ) : (
          <ul>
            {discomfort.items.map((report) => (
              <li key={report.id}>
                <strong>
                  {format.dateTime(new Date(report.reportedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: patient.timezone,
                  })}
                </strong>{' '}
                {report.sessionId && <span className="help">{t('discomfort.duringSession')}</span>}
                {report.options.length > 0 && (
                  <>
                    <br />
                    {format.list(report.options)}
                  </>
                )}
                {report.comment && (
                  <>
                    <br />
                    {t('sessions.quoted', { comment: report.comment })}
                  </>
                )}
                {report.review ? (
                  <p className="help">
                    {t('discomfort.reviewed', {
                      name: report.review.by,
                      date: format.dateTime(new Date(report.review.at), { dateStyle: 'medium' }),
                    })}
                  </p>
                ) : (
                  <ReviewReportButton patientId={patient.id} reportId={report.id} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>{t('adherence.title')}</h2>
        <p className="help">{t('adherence.help', { days: adherence.missedAfterDays })}</p>
        {adherence.weeks.length === 0 ? (
          <p>{t('adherence.none')}</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('adherence.week')}</th>
                  <th scope="col">{t('sessions.title')}</th>
                  <th scope="col">{t('adherence.snacks')}</th>
                </tr>
              </thead>
              <tbody>
                {adherence.weeks.map((week) => (
                  <tr key={week.startsOn}>
                    <td>
                      <Link href={`/patients/${patient.id}/weeks/${week.startsOn}`}>
                        {t('adherence.weekOf', {
                          date: format.dateTime(calendarDay(week.startsOn), calendarDay.format),
                        })}
                      </Link>
                    </td>
                    <td>
                      <TallyText tally={week.session} />
                    </td>
                    <td>
                      <TallyText tally={week.snack} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>{t('sessions.title')}</h2>
        {sessions.items.length === 0 ? (
          <p>{t('sessions.none')}</p>
        ) : (
          <SessionTable sessions={sessions.items} timezone={patient.timezone} />
        )}
      </section>

      {patient.account === 'active' && <PasswordResetCard patientId={patient.id} />}
    </DashboardPage>
  );
}
