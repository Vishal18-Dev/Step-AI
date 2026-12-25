'use client';

import type { ExerciseChoice } from '@step-ai/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { isoWeekdayDate } from '@/lib/calendar-day';
import {
  DOSAGE_LIMITS,
  DOSAGE_NUMBERS,
  emptyExercise,
  type ExerciseDraft,
  type SessionDraft,
} from './program-draft';

interface Props {
  number: number;
  session: SessionDraft;
  weeks: string;
  choices: ExerciseChoice[];
  onChange: (changes: Partial<SessionDraft>) => void;
  onCopy: () => void;
  onRemove: () => void;
}

export function SessionEditor({ number, session, weeks, choices, onChange, onCopy, onRemove }: Props) {
  const t = useTranslations('builder');
  const format = useFormatter();
  const { exercises } = session;

  const changeExercise = (key: string, changes: Partial<ExerciseDraft>) =>
    onChange({ exercises: exercises.map((item) => (item.key === key ? { ...item, ...changes } : item)) });

  function move(index: number, by: 1 | -1) {
    const moved = exercises[index];
    if (moved) onChange({ exercises: exercises.toSpliced(index, 1).toSpliced(index + by, 0, moved) });
  }

  const toggleDay = (day: number) =>
    onChange({
      weekdays: session.weekdays.includes(day)
        ? session.weekdays.filter((other) => other !== day)
        : [...session.weekdays, day],
    });

  return (
    <fieldset className="panel">
      <legend>{t('session', { number })}</legend>
      <div className="field-grid">
        <label>
          {t('sessionName')}
          <input
            required
            maxLength={120}
            value={session.name}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
        <label>
          {t('kind')}
          <select
            value={session.kind}
            onChange={(event) => onChange({ kind: event.target.value as SessionDraft['kind'] })}
          >
            <option value="session">{t('kinds.session')}</option>
            <option value="snack">{t('kinds.snack')}</option>
          </select>
        </label>
        {session.kind === 'snack' && (
          <label>
            {t('timesPerDay')}
            <input
              type="number"
              required
              min={1}
              max={12}
              value={session.timesPerDay}
              onChange={(event) => onChange({ timesPerDay: event.target.value })}
            />
          </label>
        )}
        {(['fromWeek', 'toWeek'] as const).map((field) => (
          <label key={field}>
            {t(field)}
            <input
              type="number"
              required
              min={1}
              max={weeks || 52}
              value={session[field]}
              onChange={(event) => onChange({ [field]: event.target.value })}
            />
          </label>
        ))}
      </div>
      <div role="group" aria-label={t('days')} className="choices">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => (
          <label key={day}>
            <input type="checkbox" checked={session.weekdays.includes(day)} onChange={() => toggleDay(day)} />
            {format.dateTime(isoWeekdayDate(day), isoWeekdayDate.format)}
          </label>
        ))}
      </div>

      <p className="help">{t('dosageHelp')}</p>
      <ol className="exercises">
        {exercises.map((exercise, index) => (
          <li key={exercise.key}>
            <ExerciseEditor
              exercise={exercise}
              choices={choices}
              onChange={(changes) => changeExercise(exercise.key, changes)}
            />
            <div className="actions">
              <button
                type="button"
                className="quiet"
                disabled={index === 0}
                aria-label={t('moveUp', { position: index + 1 })}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="quiet"
                disabled={index === exercises.length - 1}
                aria-label={t('moveDown', { position: index + 1 })}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className="quiet"
                aria-label={t('removeExerciseNamed', { position: index + 1 })}
                onClick={() => onChange({ exercises: exercises.toSpliced(index, 1) })}
              >
                {t('remove')}
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button
          type="button"
          className="quiet"
          onClick={() => onChange({ exercises: [...exercises, emptyExercise()] })}
        >
          {t('addExercise')}
        </button>
        <button type="button" className="quiet" onClick={onCopy}>
          {t('copySession')}
        </button>
        <button type="button" className="quiet" onClick={onRemove}>
          {t('removeSession')}
        </button>
      </div>
    </fieldset>
  );
}

interface ExerciseProps {
  exercise: ExerciseDraft;
  choices: ExerciseChoice[];
  onChange: (changes: Partial<ExerciseDraft>) => void;
}

function ExerciseEditor({ exercise, choices, onChange }: ExerciseProps) {
  const t = useTranslations('builder');
  const choice = choices.find(({ exerciseId }) => exerciseId === exercise.exerciseId);
  const isGone = exercise.exerciseId !== '' && !choice;
  const wasReworded =
    choice !== undefined &&
    exercise.previousVersionId !== null &&
    exercise.previousVersionId !== choice.versionId;

  return (
    <>
      <label>
        {t('exercise')}
        <select
          required
          value={choice ? exercise.exerciseId : ''}
          onChange={(event) =>
            onChange({ exerciseId: event.target.value, previousVersionId: null, previousName: null })
          }
        >
          <option value="">{t('chooseExercise')}</option>
          {choices.map(({ exerciseId, name }) => (
            <option key={exerciseId} value={exerciseId}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {isGone && <p className="warning">{t('exerciseGone', { name: exercise.previousName ?? '' })}</p>}
      {wasReworded && <p className="help">{t('exerciseReworded')}</p>}
      <div className="field-grid">
        {DOSAGE_NUMBERS.map((field) => (
          <label key={field}>
            {t(field)}
            <input
              type="number"
              min={1}
              max={DOSAGE_LIMITS[field]}
              value={exercise[field]}
              onChange={(event) => onChange({ [field]: event.target.value })}
            />
          </label>
        ))}
      </div>
      <label>
        {t('intensity')}
        <input
          maxLength={500}
          value={exercise.intensity}
          onChange={(event) => onChange({ intensity: event.target.value })}
        />
      </label>
    </>
  );
}
