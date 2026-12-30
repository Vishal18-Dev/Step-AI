import type { UnderstoodQuestion } from '@step-ai/contracts';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiFailure } from '@/api/client';
import { sendQuestion, understandQuestion } from '@/api/support-api';
import { usePatientId, useSession } from '@/session/session';
import { Body, Button, Card, ErrorMessage, Heading, Screen, TextField, Title } from '@/ui/components';
import { hush, say } from '@/ui/speech';

type Topic = NonNullable<UnderstoodQuestion['topic']>;
type Step =
  | { name: 'asking' }
  | { name: 'listening' }
  | { name: 'checking'; topic: Topic }
  | { name: 'notUnderstood' }
  | { name: 'answered'; topic: Topic }
  | { name: 'sent' | 'helped' };

/** Long enough to look like listening, while the server finds what the question is about. */
const LISTENING_MS = 1500;
const EXAMPLES = ['chair', 'howTo', 'noWeights', 'hands', 'fewer', 'missed'] as const;

/**
 * Takes a question to an answer the clinic approved, or to the physiotherapist. The app never makes up
 * an answer, and anything that sounds like a symptom goes to the safety screen instead.
 */
export default function AskScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const patientId = usePatientId();
  const { signOut } = useSession();
  const { exerciseId } = useLocalSearchParams<{ exerciseId?: string }>();
  const [text, setText] = useState('');
  const [step, setStep] = useState<Step>({ name: 'asking' });
  const [error, setError] = useState<ApiFailure['error'] | null>(null);
  const [working, setWorking] = useState(false);
  const [asked, setAsked] = useState({ id: randomUUID(), at: new Date().toISOString() });
  useEffect(() => hush, []);
  if (!patientId) return null;
  const back = () => (router.canGoBack() ? router.back() : router.dismissTo('/'));
  const fail = (problem: ApiFailure['error']) => {
    if (problem === 'signedOut') void signOut();
    else setError(problem);
  };

  async function ask(question: string) {
    const said = question.trim();
    if (!said || !patientId) return;
    setText(said);
    setError(null);
    setStep({ name: 'listening' });
    setAsked({ id: randomUUID(), at: new Date().toISOString() });
    const [result] = await Promise.all([
      understandQuestion(patientId, said),
      new Promise((resolve) => setTimeout(resolve, LISTENING_MS)),
    ]);
    if ('error' in result) {
      setStep({ name: 'asking' });
      fail(result.error);
      return;
    }
    const { outcome, topic, urgentOptionId } = result.data;
    if (outcome === 'urgent') {
      router.replace({ pathname: '/discomfort', params: { feel: urgentOptionId ?? '', said } });
    } else if (topic) {
      setStep({ name: 'checking', topic });
      say(t('ask.youWantToKnow', { meaning: topic.meaning }));
    } else {
      setStep({ name: 'notUnderstood' });
    }
  }

  async function send(topic: Topic | null, helped: boolean) {
    if (!patientId) return;
    hush();
    setWorking(true);
    setError(null);
    const result = await sendQuestion(patientId, {
      id: asked.id,
      text,
      topicId: topic?.id ?? null,
      helped,
      prescribedExerciseId: exerciseId ?? null,
      askedAt: asked.at,
    });
    setWorking(false);
    if ('error' in result) fail(result.error);
    else setStep({ name: helped ? 'helped' : 'sent' });
  }

  const askAgain = () => {
    hush();
    setText('');
    setError(null);
    setStep({ name: 'asking' });
  };
  const unwell = <Button quiet label={t('ask.unwell')} onPress={() => router.push('/discomfort')} />;
  const problem = error && (
    <ErrorMessage>{t(error === 'unreachable' ? 'ask.offline' : 'errors.failed')}</ErrorMessage>
  );
  const youSaid = <Body>{t('ask.youSaid', { text })}</Body>;

  switch (step.name) {
    case 'asking':
      return (
        <Screen>
          <Title>{t('ask.title')}</Title>
          <Body>{t('ask.help')}</Body>
          {problem}
          {unwell}
          <TextField label={t('ask.type')} value={text} onChangeText={setText} multiline maxLength={500} />
          <Button label={t('ask.submit')} disabled={!text.trim()} onPress={() => void ask(text)} />
          <Heading>{t('ask.pretend')}</Heading>
          <Body>{t('ask.prototype')}</Body>
          {EXAMPLES.map((name) => (
            <Button
              key={name}
              quiet
              label={t(`ask.examples.${name}`)}
              onPress={() => void ask(t(`ask.examples.${name}`))}
            />
          ))}
          <Button quiet label={t('ask.mine')} onPress={() => router.push('/questions')} />
          <Button quiet label={t('common.back')} onPress={back} />
        </Screen>
      );
    case 'listening':
      return (
        <Screen>
          <Title>{t('ask.listening')}</Title>
          {youSaid}
          <Body>{t('ask.simulated')}</Body>
          {unwell}
        </Screen>
      );
    case 'checking':
      return (
        <Screen>
          <Title>{t('ask.understood')}</Title>
          {youSaid}
          <Heading>{t('ask.youWantToKnow', { meaning: step.topic.meaning })}</Heading>
          {problem}
          <Button
            label={working ? t('common.working') : t('ask.yes')}
            disabled={working}
            onPress={() => {
              const { topic } = step;
              if (topic.answer === null) {
                void send(topic, false);
                return;
              }
              setStep({ name: 'answered', topic });
              say(topic.answer);
            }}
          />
          <Button
            quiet
            label={t('ask.no')}
            disabled={working}
            onPress={() => {
              hush();
              setStep({ name: 'notUnderstood' });
            }}
          />
          {unwell}
        </Screen>
      );
    case 'notUnderstood':
      return (
        <Screen>
          <Title>{t('ask.notSure')}</Title>
          {youSaid}
          <Body>{t('ask.canSend')}</Body>
          {problem}
          <Button
            label={working ? t('common.working') : t('ask.send')}
            disabled={working}
            onPress={() => void send(null, false)}
          />
          <Button quiet label={t('ask.again')} disabled={working} onPress={askAgain} />
          {unwell}
        </Screen>
      );
    case 'answered': {
      const { topic } = step;
      return (
        <Screen>
          <Title>{topic.question}</Title>
          <Card>
            <Heading>{t('ask.readyAnswer')}</Heading>
            <Body>{topic.answer}</Body>
            {topic.source && <Body>{t('ask.source', { source: topic.source })}</Body>}
            {topic.isPlaceholder && <ErrorMessage>{t('exercise.placeholder')}</ErrorMessage>}
            <Button quiet label={t('ask.hear')} onPress={() => say(topic.answer ?? '')} />
          </Card>
          <Heading>{t('ask.didItHelp')}</Heading>
          {problem}
          <Button label={t('ask.yes')} disabled={working} onPress={() => void send(topic, true)} />
          <Button
            quiet
            label={t('ask.notHelped')}
            disabled={working}
            onPress={() => void send(topic, false)}
          />
          {unwell}
        </Screen>
      );
    }
    case 'sent':
    case 'helped':
      return (
        <Screen>
          <Title>{t(step.name === 'sent' ? 'ask.sentTitle' : 'ask.helpedTitle')}</Title>
          {youSaid}
          {step.name === 'sent' && (
            <>
              <Body>{t('ask.wait')}</Body>
              <Body>{t('ask.notMonitored')}</Body>
              <Button label={t('ask.mine')} onPress={() => router.replace('/questions')} />
            </>
          )}
          <Button quiet label={t('ask.another')} onPress={askAgain} />
          <Button quiet label={t('common.back')} onPress={back} />
        </Screen>
      );
  }
}
