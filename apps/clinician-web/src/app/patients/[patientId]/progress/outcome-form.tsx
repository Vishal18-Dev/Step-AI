'use client';

import type { OutcomeRecord } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ActionForm, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

type Stage = OutcomeRecord['stage'];
const STAGES: Stage[] = ['start', 'middle', 'end'];
/** The same limits as the API. They only catch typing mistakes. */
const MEASURES = [
  { name: 'chairStands', min: 0, max: 60, step: 1 },
  { name: 'walkMetres', min: 0, max: 1000, step: 1 },
  { name: 'hba1c', min: 3, max: 20, step: 0.1 },
  { name: 'healthRating', min: 0, max: 100, step: 1 },
] as const;

interface Props {
  patientId: string;
  today: string;
  nextStage: Stage;
  lastPhoneCheck: number | null;
}

export function OutcomeForm({ patientId, today, nextStage, lastPhoneCheck }: Props) {
  const t = useTranslations('outcomes');
  const failed = useTranslations('common')('failed');
  const router = useRouter();

  async function save(form: FormData): Promise<string | null> {
    const number = (name: string) => (textFrom(form, name) ? Number(textFrom(form, name)) : null);
    const measured = {
      chairStands: number('chairStands'),
      walkMetres: number('walkMetres'),
      hba1c: number('hba1c'),
      healthRating: number('healthRating'),
    };
    if (Object.values(measured).every((value) => value === null)) return t('needsOne');
    const { data, response } = await browserApi.POST('/api/v1/patients/{patientId}/outcomes', {
      params: { path: { patientId } },
      body: {
        ...measured,
        stage: STAGES.find((stage) => stage === textFrom(form, 'stage')) ?? nextStage,
        measuredOn: textFrom(form, 'measuredOn'),
        medicineChanged: form.has('medicineChanged'),
      },
    });
    if (!data) return response.status === 409 ? t('future') : failed;
    router.refresh();
    return null;
  }

  return (
    <ActionForm submitLabel={t('save')} action={save}>
      <div className="field-grid">
        <label>
          {t('whichStage')}
          <select name="stage" defaultValue={nextStage}>
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {t(`stage.${stage}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('measuredOn')}
          <input type="date" name="measuredOn" defaultValue={today} max={today} required />
        </label>
      </div>
      {MEASURES.map(({ name, ...limits }) => (
        <label key={name}>
          {t(name)}
          {name === 'hba1c' && <span className="help">{t('hba1cHelp')}</span>}
          {name === 'chairStands' && lastPhoneCheck !== null && (
            <span className="help">{t('fromPhone', { count: lastPhoneCheck })}</span>
          )}
          <input type="number" name={name} autoComplete="off" {...limits} />
        </label>
      ))}
      <label className="check">
        <input type="checkbox" name="medicineChanged" />
        {t('medicine')}
      </label>
    </ActionForm>
  );
}
