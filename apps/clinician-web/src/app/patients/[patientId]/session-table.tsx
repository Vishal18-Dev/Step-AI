import type { PerformedSession } from '@step-ai/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { calendarDay, dayIn } from '@/lib/calendar-day';

/** What the patient reported, in the patient's own days. */
export function SessionTable({ sessions, timezone }: { sessions: PerformedSession[]; timezone: string }) {
  const t = useTranslations();
  const format = useFormatter();
  const recordedOn = (session: PerformedSession) => dayIn(timezone, session.submittedAt ?? session.startedAt);
  return (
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
          {sessions.map((session) => (
            <tr key={session.id}>
              <td>
                {format.dateTime(calendarDay(session.scheduledOn), calendarDay.format)}
                {recordedOn(session) !== session.scheduledOn && (
                  <>
                    <br />
                    <span className="help">
                      {t('sessions.recordedLate', {
                        date: format.dateTime(calendarDay(recordedOn(session)), calendarDay.format),
                      })}
                    </span>
                  </>
                )}
              </td>
              <td>
                {session.name}
                <br />
                <span className="help">
                  {session.kind === 'snack' && <>{t('sessions.snack', { number: session.occurrence })} · </>}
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
  );
}
