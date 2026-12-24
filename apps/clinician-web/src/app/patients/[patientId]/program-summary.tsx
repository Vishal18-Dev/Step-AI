import type { Program } from '@step-ai/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { calendarDay, isoWeekdayDate } from '@/lib/calendar-day';

type Exercise = Program['sessions'][number]['exercises'][number];

export function ProgramSummary({ program }: { program: Program }) {
  const t = useTranslations('program');
  const format = useFormatter();
  return (
    <div className="panel">
      <h3>{program.name}</h3>
      <p>
        {t('version', { number: program.versionNumber })} ·{' '}
        {t('summary', {
          weeks: program.weeks,
          date: format.dateTime(calendarDay(program.startsOn), calendarDay.format),
        })}
      </p>
      {program.sessions.map((session) => (
        <div key={session.id}>
          <h4>{session.name}</h4>
          <p>
            {format.list(
              session.weekdays.map((day) => format.dateTime(isoWeekdayDate(day), isoWeekdayDate.format)),
            )}
          </p>
          <ol>
            {session.exercises.map((exercise) => (
              <li key={exercise.id}>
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
    return count === null ? [] : [t(field, { count })];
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
