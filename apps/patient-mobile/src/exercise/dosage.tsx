import type { PrescribedExercise } from '@step-ai/contracts';
import { useTranslation } from 'react-i18next';
import { Body } from '@/ui/components';

/** Only what the clinician specified. Nothing is assumed for a field they left empty. */
export function Dosage({ exercise }: { exercise: PrescribedExercise }) {
  const { t } = useTranslation();
  const { sets, repetitions, durationSeconds, restSeconds, intensity } = exercise;
  return (
    <>
      {sets !== null && <Body>{t('dosage.sets', { count: sets })}</Body>}
      {repetitions !== null && <Body>{t('dosage.repetitions', { count: repetitions })}</Body>}
      {durationSeconds !== null && <Body>{t('dosage.duration', { count: durationSeconds })}</Body>}
      {restSeconds !== null && <Body>{t('dosage.rest', { count: restSeconds })}</Body>}
      {intensity !== null && <Body>{intensity}</Body>}
    </>
  );
}
