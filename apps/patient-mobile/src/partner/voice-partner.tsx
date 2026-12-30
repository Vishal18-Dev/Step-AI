import type { PrescribedExercise } from '@step-ai/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Body, Button, Card, ErrorMessage, Heading, Screen, Title } from '@/ui/components';
import { Counter } from '@/ui/counter';
import { Person } from '@/ui/person';
import { hush, say } from '@/ui/speech';

/** How long one half of a movement takes, in milliseconds. */
const PACE = { normal: 1500, slow: 2300 };
const GET_READY_MS = 3000;

interface Props {
  exercise: PrescribedExercise;
  /** What the patient said they did, or null to record nothing. */
  onFinish: (result: 'done' | 'partly_done' | null) => void;
  onHurt: () => void;
  /** Off when the exercise is only being tried, outside a session. */
  canRecord: boolean;
}

type Phase = 'ready' | 'moving' | 'paused' | 'resting' | 'asking';

/**
 * Counts aloud and sets the pace. It does not see or hear the patient, and reaching the last number
 * records nothing: the patient says what they did.
 */
export function VoicePartner({ exercise, onFinish, onHurt, canRecord }: Props) {
  const { t } = useTranslation();
  const sets = exercise.sets ?? 1;
  const repetitions = exercise.repetitions ?? 1;
  const rest = exercise.restSeconds ?? 0;
  const [phase, setPhase] = useState<Phase>('ready');
  const [set, setSet] = useState(1);
  const [count, setCount] = useState(0);
  // The first half of a movement, such as standing up. The second half goes back.
  const [isUp, setIsUp] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [left, setLeft] = useState(0);
  const [showsHow, setShowsHow] = useState(false);

  // Only this exercise has a picture and its own words so far. The rest get general ones.
  const isChair = /^sit to stand/i.test(exercise.name);
  const cue = isChair ? (isUp ? 'up' : 'down') : isUp ? 'out' : 'back';

  useEffect(() => hush, []);

  useEffect(() => {
    if (phase !== 'moving') return;
    const isFirst = count === 0 && !isUp;
    const next = setTimeout(
      () => {
        if (isUp) {
          setIsUp(false);
        } else if (count < repetitions) {
          setIsUp(true);
          setCount(count + 1);
          say(String(count + 1));
        } else if (set < sets && rest > 0) {
          setLeft(rest);
          setPhase('resting');
          say(t('partner.sayRest'));
        } else if (set < sets) {
          setSet(set + 1);
          setCount(0);
          say(t('partner.sayNextSet'));
        } else {
          setPhase('asking');
          say(t('partner.sayLast'));
        }
      },
      isFirst ? GET_READY_MS : isSlow ? PACE.slow : PACE.normal,
    );
    return () => clearTimeout(next);
  }, [phase, count, isUp, isSlow, repetitions, rest, set, sets, t]);

  useEffect(() => {
    if (phase !== 'resting') return;
    const next = setTimeout(() => {
      if (left > 1) setLeft(left - 1);
      else startSet(set + 1);
    }, 1000);
    return () => clearTimeout(next);
  });

  function startSet(number: number) {
    setSet(number);
    setCount(0);
    setIsUp(false);
    setPhase('moving');
    say(t(number === 1 ? 'partner.sayReady' : 'partner.sayNextSet'));
  }
  const pause = () => {
    hush();
    setPhase('paused');
  };
  const hurt = () => {
    pause();
    onHurt();
  };
  const hurtButton = <Button quiet label={t('partner.hurts')} onPress={hurt} />;

  if (phase === 'ready') {
    return (
      <Screen>
        <Title>{exercise.name}</Title>
        {isChair && <Person isUp={false} />}
        <Body>{t('partner.intro', { count: repetitions })}</Body>
        <Body>{t('partner.blind')}</Body>
        {exercise.precautions !== null && (
          <Card>
            <Heading>{t('exercise.precautions')}</Heading>
            <Body>{exercise.precautions}</Body>
          </Card>
        )}
        <Button label={t('partner.start')} onPress={() => startSet(1)} />
        <Button quiet label={t('common.back')} onPress={() => onFinish(null)} />
      </Screen>
    );
  }
  if (phase === 'resting') {
    return (
      <Screen>
        <Title>{t('partner.rest')}</Title>
        <Counter value={left} unit={t('partner.seconds')} />
        <Body>{t('partner.restBody')}</Body>
        <Button label={t('partner.skipRest')} onPress={() => startSet(set + 1)} />
        {hurtButton}
        <Button quiet label={t('partner.stop')} onPress={() => setPhase('asking')} />
      </Screen>
    );
  }
  if (phase === 'asking') {
    return (
      <Screen>
        <Title>{t(canRecord ? 'partner.askTitle' : 'partner.triedTitle')}</Title>
        {canRecord ? (
          <>
            <Body>{t('partner.askBody')}</Body>
            <Button label={t('partner.all', { count: sets })} onPress={() => onFinish('done')} />
            <Button quiet label={t('session.partlyDone')} onPress={() => onFinish('partly_done')} />
            <Button quiet label={t('partner.none')} onPress={() => onFinish(null)} />
          </>
        ) : (
          <>
            <Body>{t('partner.triedBody')}</Body>
            <Button label={t('common.back')} onPress={() => onFinish(null)} />
          </>
        )}
        {hurtButton}
      </Screen>
    );
  }
  const isPaused = phase === 'paused';
  return (
    <Screen>
      <Title>{exercise.name}</Title>
      <Body>{t('partner.set', { number: set, total: sets })}</Body>
      {isChair && <Person isUp={isUp} />}
      <Counter value={count} unit={t('partner.of', { count: repetitions })} />
      <Heading>
        {isPaused ? t('partner.paused') : count === 0 ? t('partner.getReady') : t(`partner.${cue}`)}
      </Heading>
      {showsHow && <Body>{exercise.instructions}</Body>}
      {isPaused ? (
        <Button
          label={t('partner.carryOn')}
          onPress={() => {
            setShowsHow(false);
            setPhase('moving');
          }}
        />
      ) : (
        <Button label={t('partner.pause')} onPress={pause} />
      )}
      {hurtButton}
      <Button
        quiet
        label={t(isSlow ? 'partner.faster' : 'partner.slower')}
        onPress={() => setIsSlow(!isSlow)}
      />
      <Button quiet label={t('partner.again')} onPress={() => startSet(set)} />
      <Button
        quiet
        label={t('partner.how')}
        onPress={() => {
          setShowsHow(true);
          setPhase('paused');
          say(exercise.instructions);
        }}
      />
      <Button
        quiet
        label={t('partner.stop')}
        onPress={() => {
          hush();
          setPhase('asking');
        }}
      />
      <ErrorMessage>{t('partner.prototype')}</ErrorMessage>
    </Screen>
  );
}
