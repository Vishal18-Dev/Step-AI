import type { ExerciseResult, PerformedSession, TodaySession } from '@step-ai/contracts';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import type { ApiResult } from '@/api/client';
import { recordExercise, startSession, submitSession } from '@/api/exercise-api';
import { Dosage } from '@/exercise/dosage';
import { useToday } from '@/exercise/use-today';
import { useSession } from '@/session/session';
import { Body, Button, Card, ErrorMessage, Heading, Screen, Title } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function SessionScreen() {
  const { state } = useSession();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  if (state.status !== 'signed-in' || !state.me.patientId) return null;
  return <LoadedSession patientId={state.me.patientId} prescribedSessionId={sessionId} />;
}

function LoadedSession(props: { patientId: string; prescribedSessionId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { today, error, reload, updatePerformed } = useToday(props.patientId);
  const session = today?.sessions.find(({ prescribed }) => prescribed.id === props.prescribedSessionId);
  const goHome = () => router.dismissTo('/');

  if (today && session) {
    return (
      <SessionSteps
        patientId={props.patientId}
        date={today.date}
        session={session}
        onConfirmed={updatePerformed}
        onOutOfDate={reload}
        onLeave={goHome}
      />
    );
  }
  return (
    <Screen>
      {today && <Body>{t('session.gone')}</Body>}
      {!today && !error && (
        <ActivityIndicator size="large" color={colors.accent} accessibilityLabel={t('common.working')} />
      )}
      {!today && error && (
        <>
          <ErrorMessage>{t(error === 'unreachable' ? 'errors.unreachable' : 'errors.failed')}</ErrorMessage>
          <Button label={t('common.retry')} onPress={() => void reload()} />
        </>
      )}
      <Button quiet label={t('session.home')} onPress={goHome} />
    </Screen>
  );
}

interface StepsProps {
  patientId: string;
  date: string;
  session: TodaySession;
  onConfirmed: (performed: PerformedSession) => void;
  onOutOfDate: () => Promise<void>;
  onLeave: () => void;
}

/**
 * Moves on only when the server has confirmed what the patient tapped. Nothing here is recorded by
 * opening a screen, by time passing, or by leaving.
 */
function SessionSteps({ patientId, date, session, onConfirmed, onOutOfDate, onLeave }: StepsProps) {
  const { t } = useTranslation();
  const { signOut } = useSession();
  const { prescribed, performed } = session;
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<'notSaved' | 'outOfDate' | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  // What was last sent. Trying the same thing again repeats it exactly, so it cannot count twice.
  const lastSent = useRef<{ action: string; id: string; at: string } | null>(null);

  async function send(
    action: string,
    request: (id: string, at: string) => Promise<ApiResult<PerformedSession>>,
  ) {
    if (working) return;
    setWorking(true);
    setError(null);
    if (lastSent.current?.action !== action) {
      lastSent.current = { action, id: randomUUID(), at: new Date().toISOString() };
    }
    const result = await request(lastSent.current.id, lastSent.current.at);
    if ('data' in result) {
      lastSent.current = null;
      setChanging(null);
      onConfirmed(result.data);
    } else if (result.error === 'signedOut') {
      await signOut();
    } else if (result.error === 'refused') {
      // Something changed elsewhere, such as this session being started on another phone.
      lastSent.current = null;
      setError('outOfDate');
      await onOutOfDate();
    } else {
      setError('notSaved');
    }
    setWorking(false);
  }

  const problem = error && <ErrorMessage>{t(`session.${error}`)}</ErrorMessage>;

  if (!performed) {
    return (
      <Screen>
        <Title>{prescribed.name}</Title>
        <Body>{t('home.exerciseCount', { count: prescribed.exercises.length })}</Body>
        {problem}
        <Button
          label={working ? t('common.working') : t('session.start')}
          disabled={working}
          onPress={() =>
            void send('start', (id, at) =>
              startSession(patientId, {
                id,
                prescribedSessionId: prescribed.id,
                scheduledOn: date,
                startedAt: at,
              }),
            )
          }
        />
        <Button quiet label={t('session.home')} onPress={onLeave} />
      </Screen>
    );
  }

  if (performed.submittedAt) {
    return (
      <Screen>
        <Title>{t('session.savedTitle')}</Title>
        <Body>{t(`status.${performed.status}`)}</Body>
        <Body>{t('session.savedBody')}</Body>
        <Button label={t('session.home')} onPress={onLeave} />
      </Screen>
    );
  }

  const resultOf = (exerciseId: string) =>
    performed.exercises.find((exercise) => exercise.prescribedExerciseId === exerciseId)?.result ?? null;
  const index = prescribed.exercises.findIndex(({ id }) =>
    changing ? id === changing : resultOf(id) === null,
  );
  const exercise = prescribed.exercises[index];

  if (exercise) {
    const answer = (result: ExerciseResult) =>
      void send(`${exercise.id}:${result}`, (id, at) =>
        recordExercise(patientId, performed.id, {
          id,
          prescribedExerciseId: exercise.id,
          result,
          recordedAt: at,
        }),
      );
    return (
      <Screen key={exercise.id}>
        <Body>{t('session.position', { number: index + 1, total: prescribed.exercises.length })}</Body>
        <Title>{exercise.name}</Title>
        {exercise.isPlaceholder && <ErrorMessage>{t('session.placeholder')}</ErrorMessage>}
        <Card>
          <Dosage exercise={exercise} />
        </Card>
        <Body>{exercise.instructions}</Body>
        {exercise.precautions !== null && (
          <Card>
            <Heading>{t('session.precautions')}</Heading>
            <Body>{exercise.precautions}</Body>
          </Card>
        )}
        {problem}
        <Button label={t('session.done')} disabled={working} onPress={() => answer('done')} />
        <Button
          quiet
          label={t('session.partlyDone')}
          disabled={working}
          onPress={() => answer('partly_done')}
        />
        <Button quiet label={t('session.skip')} disabled={working} onPress={() => answer('skipped')} />
        <Button quiet label={t('session.leave')} disabled={working} onPress={onLeave} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{t('session.reviewTitle')}</Title>
      <Body>{t('session.reviewBody')}</Body>
      {prescribed.exercises.map(({ id, name }) => (
        <Card key={id}>
          <Body>{name}</Body>
          <Body>{t(`result.${resultOf(id) ?? 'none'}`)}</Body>
          <Button
            quiet
            label={t('session.change')}
            accessibilityLabel={t('session.changeNamed', { name })}
            disabled={working}
            onPress={() => setChanging(id)}
          />
        </Card>
      ))}
      {problem}
      <Button
        label={working ? t('common.working') : t('session.submit')}
        disabled={working}
        onPress={() => void send('submit', (_id, at) => submitSession(patientId, performed.id, at))}
      />
    </Screen>
  );
}
