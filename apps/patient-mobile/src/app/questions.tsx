import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchQuestions, markSeen } from '@/api/support-api';
import { useLoaded } from '@/exercise/use-loaded';
import { usePatientId } from '@/session/session';
import { Body, Button, Card, Heading, Screen, Title } from '@/ui/components';
import { dayOf } from '@/ui/dates';
import { Loading, LoadProblem } from '@/ui/loading';
import { hush, say } from '@/ui/speech';

export default function QuestionsScreen() {
  const patientId = usePatientId();
  return patientId && <MyQuestions patientId={patientId} />;
}

function MyQuestions({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data, savedAt, error, reload } = useLoaded(
    useCallback(() => fetchQuestions(patientId), [patientId]),
  );
  const hasNew = savedAt === undefined && data?.items.some(({ reply }) => reply && !reply.seen);
  useEffect(() => {
    // The replies are on the screen now, so Home can stop pointing to them.
    if (hasNew) void markSeen(patientId, 'replies');
  }, [hasNew, patientId]);
  useEffect(() => hush, []);

  return (
    <Screen>
      <Title>{t('ask.mine')}</Title>
      {!data && !error && <Loading />}
      <LoadProblem error={error} savedAt={savedAt} retry={() => void reload()} />
      {data?.items.length === 0 && <Body>{t('ask.none')}</Body>}
      {data?.items.map(({ id, text, askedAt, reply, reason, shownAnswer }) => (
        <Card key={id}>
          <Heading>{text}</Heading>
          <Body>
            {t(`ask.status.${reply ? 'replied' : reason === 'answered' ? 'answered' : 'waiting'}`)}.{' '}
            {t('ask.askedOn', { day: dayOf(askedAt) })}
          </Body>
          {reply ? (
            <>
              <Body>{t('ask.replyFrom', { name: reply.by, text: reply.text })}</Body>
              <Button
                quiet
                label={t('ask.hearReply')}
                accessibilityLabel={t('ask.hearReplyNamed', { question: text })}
                onPress={() => say(reply.text)}
              />
            </>
          ) : (
            reason === 'answered' && shownAnswer !== null && <Body>{shownAnswer}</Body>
          )}
        </Card>
      ))}
      <Button label={t('ask.open')} onPress={() => router.push('/ask')} />
      <Button
        quiet
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.dismissTo('/'))}
      />
    </Screen>
  );
}
