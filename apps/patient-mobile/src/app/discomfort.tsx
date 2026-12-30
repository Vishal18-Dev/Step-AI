import { randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutbox } from '@/offline/outbox';
import { usePatientId } from '@/session/session';
import { useSetup } from '@/session/setup';
import { Body, Button, Card, Choice, ErrorMessage, Heading, Screen, TextField, Title } from '@/ui/components';
import { WordingSections } from '@/ui/wording-sections';

/** Shows the clinic's wording and passes on what the patient says. It gives no advice of its own. */
export default function DiscomfortScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const patientId = usePatientId();
  const { add, waiting, refused, isStuck, sendNow } = useOutbox();
  const { state } = useSetup();
  // `feel` and `said` come from a question that sounded like a symptom. The patient can change both.
  const { sessionId, feel, said } = useLocalSearchParams<{
    sessionId?: string;
    feel?: string;
    said?: string;
  }>();
  const [chosen, setChosen] = useState<string[]>(feel ? [feel] : []);
  const [comment, setComment] = useState(said ?? '');
  const [status, setStatus] = useState<'editing' | 'working' | 'saved' | 'notSaved'>('editing');
  const [callFailed, setCallFailed] = useState(false);
  const [id] = useState(() => randomUUID());
  if (!patientId || state.status !== 'ready') return null;
  const { guidance, options, emergencyNumber } = state.wording.discomfort;
  const back = () => (router.canGoBack() ? router.back() : router.dismissTo('/'));

  // The same for every answer. Deciding how serious something is belongs to people, not the app.
  const help = (
    <Card>
      <Button
        label={t('discomfort.call', { number: emergencyNumber })}
        onPress={() => void Linking.openURL(`tel:${emergencyNumber}`).catch(() => setCallFailed(true))}
      />
      {callFailed && <ErrorMessage>{t('discomfort.callFailed', { number: emergencyNumber })}</ErrorMessage>}
      <WordingSections sections={guidance} isReviewed={state.wording.isReviewed} />
    </Card>
  );

  async function save() {
    setStatus('working');
    const picked = options.filter((option) => chosen.includes(option.id));
    const words = picked.map(({ label }) => label);
    try {
      await add({
        kind: 'discomfort',
        id,
        about: [...words, comment.trim()].filter(Boolean).join(', '),
        body: {
          id,
          sessionId: sessionId ?? null,
          optionIds: picked.map((option) => option.id),
          comment: comment.trim() || null,
          reportedAt: new Date().toISOString(),
        },
      });
      setStatus('saved');
    } catch {
      setStatus('notSaved');
    }
  }

  if (status === 'saved') {
    const isThis = (item: { id: string }) => item.id === id;
    const outcome = refused.some(isThis)
      ? 'refused'
      : !waiting.some(isThis)
        ? 'sent'
        : isStuck
          ? 'waiting'
          : 'sending';
    return (
      <Screen>
        <Title>{t(`discomfort.${outcome}Title`)}</Title>
        {outcome === 'refused' && (
          <ErrorMessage>
            {t('outbox.refusedReport', { about: refused.find(isThis)?.about ?? '' })}
          </ErrorMessage>
        )}
        {outcome === 'waiting' && (
          <>
            <ErrorMessage>{t('discomfort.waitingBody')}</ErrorMessage>
            <Button quiet label={t('outbox.sendNow')} onPress={sendNow} />
          </>
        )}
        {help}
        {outcome === 'sent' && <Body>{t('discomfort.notMonitored')}</Body>}
        <Button label={t('common.back')} onPress={back} />
      </Screen>
    );
  }
  const working = status === 'working';
  return (
    <Screen>
      <Title>{t('discomfort.title')}</Title>
      {help}
      <Heading>{t('discomfort.what')}</Heading>
      {options.map((option) => (
        <Choice
          key={option.id}
          kind="checkbox"
          label={option.label}
          selected={chosen.includes(option.id)}
          onPress={() => {
            setChosen((current) =>
              current.includes(option.id)
                ? current.filter((one) => one !== option.id)
                : [...current, option.id],
            );
          }}
        />
      ))}
      <TextField
        label={t('discomfort.comment')}
        value={comment}
        onChangeText={(text) => {
          setComment(text);
        }}
        multiline
        maxLength={2000}
      />
      <Body>{t('discomfort.notMonitored')}</Body>
      {status === 'notSaved' && <ErrorMessage>{t('discomfort.notSaved')}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('discomfort.send')}
        disabled={working || (chosen.length === 0 && comment.trim() === '')}
        onPress={() => void save()}
      />
      <Button quiet label={t('common.back')} disabled={working} onPress={back} />
    </Screen>
  );
}
