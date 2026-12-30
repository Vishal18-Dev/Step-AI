import type { Difficulty, ExerciseResult, TodaySession } from '@step-ai/contracts';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExerciseGuide } from '@/exercise/exercise-guide';
import { Timer } from '@/exercise/timer';
import { useToday } from '@/exercise/use-today';
import type { Change } from '@/offline/changes';
import { useOutbox } from '@/offline/outbox';
import { OutboxNotice } from '@/offline/outbox-notice';
import { VoicePartner } from '@/partner/voice-partner';
import { usePatientId } from '@/session/session';
import { Body, Button, Card, Choice, ErrorMessage, Heading, Screen, TextField, Title } from '@/ui/components';
import { longDay } from '@/ui/dates';
import { Loading, LoadProblem } from '@/ui/loading';

const DIFFICULTIES: Difficulty[] = ['easy', 'manageable', 'hard'];

export default function SessionScreen() {
  const patientId = usePatientId();
  const { sessionId, occurrence, day } = useLocalSearchParams<{
    sessionId: string;
    occurrence?: string;
    day?: string;
  }>();
  return (
    patientId && (
      <LoadedSession
        patientId={patientId}
        prescribedSessionId={sessionId}
        occurrence={Number(occurrence ?? 1)}
        day={day}
      />
    )
  );
}

interface LoadedSessionProps {
  patientId: string;
  prescribedSessionId: string;
  occurrence: number;
  /** Given when recording an earlier day. */
  day?: string;
}

function LoadedSession(props: LoadedSessionProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { today, error, reload } = useToday(props.patientId, props.day);
  const session = today?.sessions.find(
    ({ prescribed, occurrence }) =>
      prescribed.id === props.prescribedSessionId && occurrence === props.occurrence,
  );
  const goHome = () => router.dismissTo('/');

  if (today && session) {
    return (
      <SessionSteps
        date={today.date}
        isEarlier={props.day !== undefined}
        session={session}
        onLeave={goHome}
      />
    );
  }
  return (
    <Screen>
      {today && <Body>{t('session.gone')}</Body>}
      {!today && !error && <Loading />}
      {!today && <LoadProblem error={error} retry={() => void reload()} />}
      <Button quiet label={t('session.home')} onPress={goHome} />
    </Screen>
  );
}

interface StepsProps {
  date: string;
  isEarlier: boolean;
  session: TodaySession;
  onLeave: () => void;
}

/**
 * Works the same with and without a connection. Nothing here is recorded by
 * opening a screen, by time passing, or by leaving.
 */
function SessionSteps({ date, isEarlier, session, onLeave }: StepsProps) {
  const { t } = useTranslation();
  const { add, waiting } = useOutbox();
  const router = useRouter();
  const { prescribed, occurrence, performed } = session;
  const [working, setWorking] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  const [changing, setChanging] = useState<string | null>(null);
  const [withPartner, setWithPartner] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [comment, setComment] = useState('');
  const isSaving = useRef(false);

  /** Moves on once the answer is safely on the phone. Sending it goes on in the background. */
  async function save(makeChange: (id: string, at: string) => Change): Promise<boolean> {
    if (isSaving.current) return false;
    isSaving.current = true;
    setWorking(true);
    setNotSaved(false);
    try {
      await add(makeChange(randomUUID(), new Date().toISOString()));
      setChanging(null);
      return true;
    } catch {
      setNotSaved(true);
      return false;
    } finally {
      isSaving.current = false;
      setWorking(false);
    }
  }

  const about = t('session.about', { name: prescribed.name, day: longDay(date) });
  const problem = (
    <>
      {notSaved && <ErrorMessage>{t('session.notSaved')}</ErrorMessage>}
      <OutboxNotice isBrief />
    </>
  );

  if (!performed) {
    return (
      <Screen>
        <Title>{prescribed.name}</Title>
        {isEarlier && <Body>{t('session.earlier', { day: longDay(date) })}</Body>}
        <Body>{t('home.exerciseCount', { count: prescribed.exercises.length })}</Body>
        {problem}
        <Button
          label={working ? t('common.working') : t('session.start')}
          disabled={working}
          onPress={() =>
            void save((id, at) => ({
              kind: 'start',
              id,
              about,
              sessionId: id,
              body: {
                id,
                prescribedSessionId: prescribed.id,
                scheduledOn: date,
                occurrence,
                startedAt: at,
              },
            }))
          }
        />
        <Button quiet label={t('session.home')} onPress={onLeave} />
      </Screen>
    );
  }

  const resultOf = (exerciseId: string) =>
    performed.exercises.find((exercise) => exercise.prescribedExerciseId === exerciseId)?.result ?? null;
  const record = (exerciseId: string, result: ExerciseResult) =>
    save((id, at) => ({
      kind: 'record',
      id,
      about,
      sessionId: performed.id,
      body: { id, prescribedExerciseId: exerciseId, result, recordedAt: at },
    }));
  const counts = t('session.counts', {
    done: prescribed.exercises.filter(({ id }) => resultOf(id) === 'done').length,
    total: prescribed.exercises.length,
  });
  const discomfort = (
    <Button
      quiet
      label={t('discomfort.report')}
      disabled={working}
      onPress={() => router.push({ pathname: '/discomfort', params: { sessionId: performed.id } })}
    />
  );

  if (performed.submittedAt) {
    const isSent = !waiting.some((item) => item.kind !== 'discomfort' && item.sessionId === performed.id);
    return (
      <Screen>
        <Title>{t(isSent ? 'session.savedTitle' : 'session.onPhoneTitle')}</Title>
        <Body>{t(`status.${performed.status}`)}</Body>
        <Body>{counts}</Body>
        <Body>{t(isSent ? 'session.savedBody' : 'session.onPhoneBody')}</Body>
        {isSent && problem}
        <Button label={t('session.home')} onPress={onLeave} />
        {discomfort}
      </Screen>
    );
  }

  if (isStopping) {
    const stop = async () => {
      // One at a time, so a problem leaves the rest unanswered instead of guessed.
      for (const { id } of prescribed.exercises) {
        if (resultOf(id) === null && !(await record(id, 'skipped'))) return;
      }
      setIsStopping(false);
    };
    return (
      <Screen>
        <Title>{t('session.stopTitle')}</Title>
        <Body>{t('session.stopBody')}</Body>
        {problem}
        <Button
          label={working ? t('common.working') : t('session.stopConfirm')}
          disabled={working}
          onPress={() => void stop()}
        />
        <Button
          quiet
          label={t('session.keepGoing')}
          disabled={working}
          onPress={() => setIsStopping(false)}
        />
        {discomfort}
      </Screen>
    );
  }

  const index = prescribed.exercises.findIndex(({ id }) =>
    changing ? id === changing : resultOf(id) === null,
  );
  const exercise = prescribed.exercises[index];

  if (exercise) {
    const answer = (result: ExerciseResult) => void record(exercise.id, result);
    const { durationSeconds, restSeconds } = exercise;
    if (withPartner) {
      return (
        <VoicePartner
          key={exercise.id}
          exercise={exercise}
          canRecord
          onFinish={(result) => {
            setWithPartner(false);
            if (result) answer(result);
          }}
          onHurt={() => router.push({ pathname: '/discomfort', params: { sessionId: performed.id } })}
        />
      );
    }
    return (
      <Screen key={exercise.id}>
        <Body>{t('session.position', { number: index + 1, total: prescribed.exercises.length })}</Body>
        <Title>{exercise.name}</Title>
        <ExerciseGuide exercise={exercise} />
        {exercise.repetitions !== null && (
          <Button quiet label={t('partner.open')} disabled={working} onPress={() => setWithPartner(true)} />
        )}
        {durationSeconds !== null && <Timer label={t('timer.exercise')} seconds={durationSeconds} />}
        {restSeconds !== null && <Timer label={t('timer.rest')} seconds={restSeconds} />}
        {problem}
        <Button label={t('session.done')} disabled={working} onPress={() => answer('done')} />
        <Button
          quiet
          label={t('session.partlyDone')}
          disabled={working}
          onPress={() => answer('partly_done')}
        />
        <Button quiet label={t('session.skip')} disabled={working} onPress={() => answer('skipped')} />
        <Button
          quiet
          label={t('ask.open')}
          disabled={working}
          onPress={() => router.push({ pathname: '/ask', params: { exerciseId: exercise.id } })}
        />
        {discomfort}
        <Button quiet label={t('session.pause')} disabled={working} onPress={onLeave} />
        {!changing && (
          <Button quiet label={t('session.stop')} disabled={working} onPress={() => setIsStopping(true)} />
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{t('session.reviewTitle')}</Title>
      <Body>{t('session.reviewBody')}</Body>
      <Body>{counts}</Body>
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
      <Heading>{t('feedback.difficulty')}</Heading>
      {DIFFICULTIES.map((option) => (
        <Choice
          key={option}
          kind="radio"
          label={t(`feedback.${option}`)}
          selected={difficulty === option}
          onPress={() => setDifficulty(difficulty === option ? null : option)}
        />
      ))}
      <TextField
        label={t('feedback.comment')}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={2000}
      />
      {discomfort}
      {problem}
      <Button
        label={working ? t('common.working') : t('session.submit')}
        disabled={working}
        onPress={() =>
          void save((id, at) => ({
            kind: 'submit',
            id,
            about,
            sessionId: performed.id,
            body: { submittedAt: at, difficulty, comment: comment.trim() || null },
          }))
        }
      />
    </Screen>
  );
}
