import { randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { reportDiscomfort } from '@/api/patient-api';
import { usePatientId, useSession } from '@/session/session';
import { useSetup } from '@/session/setup';
import { Body, Button, Card, Choice, ErrorMessage, Heading, Screen, TextField, Title } from '@/ui/components';
import { WordingSections } from '@/ui/wording-sections';

/** Shows the clinic's wording and passes on what the patient says. It gives no advice of its own. */
export default function DiscomfortScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const patientId = usePatientId();
  const { signOut } = useSession();
  const { state } = useSetup();
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [chosen, setChosen] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState<'editing' | 'working' | 'sent' | 'notSent'>('editing');
  const [callFailed, setCallFailed] = useState(false);
  // Trying again repeats the same report. Changing it makes a new one, so the change is never lost.
  const [id, setId] = useState(() => randomUUID());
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

  async function send(patient: string) {
    setStatus('working');
    const result = await reportDiscomfort(patient, {
      id,
      sessionId: sessionId ?? null,
      optionIds: chosen,
      comment: comment.trim() || null,
      reportedAt: new Date().toISOString(),
    });
    if ('data' in result) setStatus('sent');
    else if (result.error === 'signedOut') await signOut();
    else setStatus('notSent');
  }

  if (status === 'sent') {
    return (
      <Screen>
        <Title>{t('discomfort.sentTitle')}</Title>
        {help}
        <Body>{t('discomfort.notMonitored')}</Body>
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
            setId(randomUUID());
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
          setId(randomUUID());
          setComment(text);
        }}
        multiline
        maxLength={2000}
      />
      <Body>{t('discomfort.notMonitored')}</Body>
      {status === 'notSent' && <ErrorMessage>{t('discomfort.notSent')}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('discomfort.send')}
        disabled={working || (chosen.length === 0 && comment.trim() === '')}
        onPress={() => void send(patientId)}
      />
      <Button quiet label={t('common.back')} disabled={working} onPress={back} />
    </Screen>
  );
}
