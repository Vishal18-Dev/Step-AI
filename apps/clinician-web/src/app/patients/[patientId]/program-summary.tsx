import type { Program } from '@step-ai/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { calendarDay, isoWeekdayDate } from '@/lib/calendar-day';

type Session = Program['sessions'][number];
type Exercise = Pick<
  Session['exercises'][number],
  'name' | 'isPlaceholder' | 'sets' | 'repetitions' | 'durationSeconds' | 'restSeconds' | 'intensity'
>;

interface Props {
  /** A published program, or one that is about to be. */
  program: Pick<Program, 'name' | 'weeks' | 'startsOn'> & {
    versionNumber?: number;
    sessions: (Pick<Session, 'name' | 'kind' | 'timesPerDay' | 'weekdays' | 'fromWeek' | 'toWeek'> & {
      exercises: Exercise[];
    })[];
  };
}

export function ProgramSummary({ program }: Props) {
  const t = useTranslations('program');
  const format = useFormatter();
  const startsOn = calendarDay(program.startsOn);
  return (
    <div className="panel">
      <h3>{program.name}</h3>
      <p>
        {program.versionNumber !== undefined && <>{t('version', { number: program.versionNumber })} · </>}
        {t('summary', { weeks: program.weeks, date: format.dateTime(startsOn, calendarDay.format) })}
      </p>
      {program.sessions.map((session, sessionIndex) => (
        // Sessions never change place here, and two may share a name.
        <div key={sessionIndex} className="summary-session">
          <h4>{session.name}</h4>
          <p>
            {session.kind === 'snack' && <>{t('snack', { count: session.timesPerDay })} · </>}
            {t('sessionWeeks', { from: session.fromWeek, to: session.toWeek })} ·{' '}
            {format.list(
              session.weekdays.map((day) => format.dateTime(isoWeekdayDate(day), isoWeekdayDate.format)),
            )}
          </p>
          <ol>
            {session.exercises.map((exercise, index) => (
              <li key={index}>
                <strong>{exercise.name}</strong>
                {exercise.isPlaceholder && <span className="warning"> {t('placeholder')}</span>}
                <br />
                <Dosage exercise={exercise} />
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** Only what the clinician specified. Nothing is assumed for a field they left empty. */
function Dosage({ exercise }: { exercise: Exercise }) {
  const t = useTranslations('dosage');
  const parts = (['sets', 'repetitions', 'durationSeconds', 'restSeconds'] as const).flatMap((field) => {
    const count = exercise[field];
    if (count === null) return [];
    if (field === 'durationSeconds' && count % 60 === 0) return [t('durationMinutes', { count: count / 60 })];
    return [t(field, { count })];
  });
  return (
    <>
      {parts.join(' · ')}
      {exercise.intensity && (
        <>
          <br />
          {exercise.intensity}
        </>
      )}
    </>
  );
}
