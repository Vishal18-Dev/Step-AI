'use client';

import type { ExerciseChoice, Program } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';
import { isoWeekdayDate } from '@/lib/calendar-day';

interface Props {
  patientId: string;
  current: Program | null;
  exercises: ExerciseChoice[];
}

const numberFrom = (form: FormData, name: string) => {
  const text = textFrom(form, name);
  return text === '' ? null : Number(text);
};

/** One session with one exercise for now. The API already accepts more of both. */
export function ProgramForm({ patientId, current, exercises }: Props) {
  const t = useTranslations('programForm');
  const common = useTranslations('common');
  const format = useFormatter();
  const router = useRouter();
  const session = current?.sessions[0];
  const exercise = session?.exercises[0];

  async function publish(form: FormData): Promise<string | null> {
    const weekdays = form.getAll('weekday').map(Number);
    if (weekdays.length === 0) return t('daysMissing');
    const weeks = Number(textFrom(form, 'weeks'));

    const { data, response } = await browserApi.POST('/api/v1/patients/{patientId}/program/versions', {
      params: { path: { patientId } },
      body: {
        name: textFrom(form, 'name'),
        startsOn: textFrom(form, 'startsOn'),
        weeks,
        sessions: [
          {
            name: textFrom(form, 'sessionName'),
            weekdays,
            fromWeek: 1,
            toWeek: weeks,
            exercises: [
              {
                exerciseVersionId: textFrom(form, 'exerciseVersionId'),
                sets: numberFrom(form, 'sets'),
                repetitions: numberFrom(form, 'repetitions'),
                durationSeconds: numberFrom(form, 'durationSeconds'),
                restSeconds: numberFrom(form, 'restSeconds'),
                intensity: textFrom(form, 'intensity').trim() || null,
              },
            ],
          },
        ],
      },
    });
    if (response.status === 400) return t('invalid');
    if (!data) return common('failed');
    router.push(`/patients/${patientId}`);
    router.refresh();
    return null;
  }

  return (
    <ActionForm submitLabel={t('submit')} action={publish}>
      <Field label={t('name')} name="name" maxLength={120} defaultValue={current?.name} />
      <Field label={t('startsOn')} name="startsOn" type="date" defaultValue={current?.startsOn} />
      <Field label={t('weeks')} name="weeks" type="number" min={1} max={52} defaultValue={current?.weeks} />
      <Field label={t('sessionName')} name="sessionName" maxLength={120} defaultValue={session?.name} />
      <fieldset>
        <legend>{t('days')}</legend>
        <div className="choices">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <label key={day}>
              <input
                type="checkbox"
                name="weekday"
                value={day}
                defaultChecked={session?.weekdays.includes(day)}
              />
              {format.dateTime(isoWeekdayDate(day), isoWeekdayDate.format)}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        {t('exercise')}
        <select name="exerciseVersionId" required>
          {exercises.map((choice) => (
            <option key={choice.versionId} value={choice.versionId}>
              {choice.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>{t('dosage')}</legend>
        <p className="help">{t('dosageHelp')}</p>
        <div className="field-grid">
          {(['sets', 'repetitions', 'durationSeconds', 'restSeconds'] as const).map((name) => (
            <Field
              key={name}
              label={t(name)}
              name={name}
              type="number"
              min={1}
              required={false}
              defaultValue={exercise?.[name] ?? undefined}
            />
          ))}
        </div>
        <Field
          label={t('intensity')}
          name="intensity"
          maxLength={500}
          required={false}
          defaultValue={exercise?.intensity ?? undefined}
        />
      </fieldset>
    </ActionForm>
  );
}
