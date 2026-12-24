import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { calendarDay } from '@/lib/calendar-day';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { InvitationCard } from './invitation-card';
import { ProgramSummary } from './program-summary';

export default async function PatientPage({ params }: PageProps<'/patients/[patientId]'>) {
  const me = await requireClinician();
  const path = { patientId: (await params).patientId };
  const api = await serverApi();
  const [patient, { program }, history, sessions, discomfort] = await Promise.all([
    api.GET('/api/v1/patients/{patientId}', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/program', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/program/versions', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/sessions', { params: { path } }).then(required),
    api.GET('/api/v1/patients/{patientId}/discomfort-reports', { params: { path } }).then(required),
  ]);

  const t = await getTranslations();
  const format = await getFormatter();

  return (
    <DashboardPage signedInAs={me.name} title={patient.displayName}>
      <p>
        <Link href="/patients">{t('patient.back')}</Link>
      </p>
      <p>
        {t('patient.timezone')}: {patient.timezone}
        <br />
        {t('patient.account')}: {t(`account.${patient.account}`)}
      </p>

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
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>{t('sessions.title')}</h2>
        {sessions.items.length === 0 ? (
          <p>{t('sessions.none')}</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('sessions.day')}</th>
                  <th scope="col">{t('sessions.session')}</th>
                  <th scope="col">{t('sessions.status')}</th>
                  <th scope="col">{t('sessions.exercises')}</th>
                  <th scope="col">{t('sessions.feedback')}</th>
                </tr>
              </thead>
              <tbody>
                {sessions.items.map((session) => (
                  <tr key={session.id}>
                    <td>{format.dateTime(calendarDay(session.scheduledOn), calendarDay.format)}</td>
                    <td>
                      {session.name}
                      <br />
                      <span className="help">
                        {session.kind === 'snack' && (
                          <>{t('sessions.snack', { number: session.occurrence })} · </>
                        )}
                        {t('program.version', { number: session.programVersionNumber })}
                      </span>
                    </td>
                    <td>{t(`sessionStatus.${session.status}`)}</td>
                    <td>
                      <ul className="plain">
                        {session.exercises.map((exercise) => (
                          <li key={exercise.prescribedExerciseId}>
                            {t('sessions.reported', {
                              name: exercise.name,
                              result: t(`result.${exercise.result ?? 'none'}`),
                            })}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      {session.difficulty && t(`difficulty.${session.difficulty}`)}
                      {session.difficulty && session.comment && <br />}
                      {session.comment && t('sessions.quoted', { comment: session.comment })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardPage>
  );
}
