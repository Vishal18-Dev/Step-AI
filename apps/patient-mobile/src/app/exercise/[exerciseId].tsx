import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchProgram } from '@/api/patient-api';
import { ExerciseGuide } from '@/exercise/exercise-guide';
import { useLoaded } from '@/exercise/use-loaded';
import { VoicePartner } from '@/partner/voice-partner';
import { usePatientId } from '@/session/session';
import { Body, Button, Screen, Title } from '@/ui/components';
import { Loading, LoadProblem } from '@/ui/loading';

export default function ExerciseScreen() {
  const patientId = usePatientId();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return patientId && <Exercise patientId={patientId} exerciseId={exerciseId} />;
}

/** One exercise from the current program, to read before or outside a session. */
function Exercise({ patientId, exerciseId }: { patientId: string; exerciseId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data, savedAt, error, reload } = useLoaded(useCallback(() => fetchProgram(patientId), [patientId]));
  const exercise = data?.program?.sessions
    .flatMap(({ exercises }) => exercises)
    .find(({ id }) => id === exerciseId);
  const [withPartner, setWithPartner] = useState(false);
  if (exercise && withPartner) {
    return (
      <VoicePartner
        exercise={exercise}
        canRecord={false}
        onFinish={() => setWithPartner(false)}
        onHurt={() => router.push('/discomfort')}
      />
    );
  }

  return (
    <Screen>
      {!data && !error && <Loading />}
      <LoadProblem error={error} savedAt={savedAt} retry={() => void reload()} />
      {data && !exercise && <Body>{t('exercise.gone')}</Body>}
      {exercise && (
        <>
          <Title>{exercise.name}</Title>
          <ExerciseGuide exercise={exercise} />
          {exercise.repetitions !== null && (
            <Button label={t('partner.try')} onPress={() => setWithPartner(true)} />
          )}
          <Button
            quiet
            label={t('ask.open')}
            onPress={() => router.push({ pathname: '/ask', params: { exerciseId: exercise.id } })}
          />
        </>
      )}
      <Button
        quiet
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.dismissTo('/program'))}
      />
    </Screen>
  );
}
