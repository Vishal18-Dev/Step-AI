import type { StrengthCheck } from '@step-ai/contracts';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { fetchStrengthChecks, sendStrengthCheck } from '@/api/support-api';
import { useLoaded } from '@/exercise/use-loaded';
import { usePatientId, useSession } from '@/session/session';
import { Body, Button, Card, ErrorMessage, Screen, Title } from '@/ui/components';
import { Counter } from '@/ui/counter';
import { dayOf } from '@/ui/dates';
import { Loading, LoadProblem } from '@/ui/loading';
import { Person } from '@/ui/person';
import { hush, say } from '@/ui/speech';
import { colors } from '@/ui/theme';

const SECONDS = 30;
/** The pretend camera runs through the 30 seconds faster, so that a demonstration does not drag. */
const SPEED = 3;
const PRETEND_STANDS = 11;
/** Smaller changes can come from the day or the chair. */
const REAL_CHANGE = 3;
const MOST = 60;

export default function StrengthCheckScreen() {
  const patientId = usePatientId();
  return patientId && <StrengthCheckSteps patientId={patientId} />;
}

/**
 * Standing up from a chair as often as possible in 30 seconds. The camera is only pretend: nothing is
 * filmed and the count is made up. The patient always corrects or confirms the number themselves.
 */
function StrengthCheckSteps({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { signOut } = useSession();
  const { data, error, reload } = useLoaded(useCallback(() => fetchStrengthChecks(patientId), [patientId]));
  const [step, setStep] = useState<'ready' | 'counting' | 'confirming' | 'sent'>('ready');
  const [ticks, setTicks] = useState(0);
  const [stands, setStands] = useState(PRETEND_STANDS);
  const [check, setCheck] = useState({ id: '', at: '' });
  const [saved, setSaved] = useState<StrengthCheck[]>([]);
  const [working, setWorking] = useState(false);
  const [notSent, setNotSent] = useState(false);
  const back = () => {
    hush();
    if (router.canGoBack()) router.back();
    else router.dismissTo('/');
  };
  useEffect(() => hush, []);

  useEffect(() => {
    if (step !== 'counting') return;
    const next = setTimeout(() => {
      if (ticks + 1 < SECONDS) {
        setTicks(ticks + 1);
        return;
      }
      setStep('confirming');
      say(t('strength.sayCounted', { count: PRETEND_STANDS }));
    }, 1000 / SPEED);
    return () => clearTimeout(next);
  }, [step, ticks, t]);

  function start() {
    setTicks(0);
    setStands(PRETEND_STANDS);
    setNotSent(false);
    setCheck({ id: randomUUID(), at: new Date().toISOString() });
    setStep('counting');
    say(t('strength.sayStart'));
  }
  async function send() {
    setWorking(true);
    setNotSent(false);
    const result = await sendStrengthCheck(patientId, {
      id: check.id,
      stands,
      counted: PRETEND_STANDS,
      measuredAt: check.at,
    });
    setWorking(false);
    if ('data' in result) {
      setSaved(result.data.items);
      setStep('sent');
    } else if (result.error === 'signedOut') {
      await signOut();
    } else {
      setNotSent(true);
    }
  }

  if (step === 'counting') {
    const done = (ticks / SECONDS) * PRETEND_STANDS;
    return (
      <Screen>
        <Title>{t('strength.title')}</Title>
        <Person camera isUp={done % 1 >= 0.5} />
        <Counter value={Math.floor(done + 0.5)} unit={t('strength.times')} />
        <Body>{t('timer.left', { count: SECONDS - ticks })}</Body>
        <ErrorMessage>{t('strength.simulated')}</ErrorMessage>
        <Button label={t('strength.stop')} onPress={() => setStep('ready')} />
        <Button
          quiet
          label={t('ask.unwell')}
          onPress={() => {
            setStep('ready');
            router.push('/discomfort');
          }}
        />
      </Screen>
    );
  }
  if (step === 'confirming') {
    return (
      <Screen>
        <Title>{t('strength.counted', { count: PRETEND_STANDS })}</Title>
        <Body>{t('strength.correct')}</Body>
        <Counter value={stands} unit={t('strength.times')} />
        <Button
          quiet
          label={t('strength.fewer')}
          disabled={stands === 0}
          onPress={() => setStands(stands - 1)}
        />
        <Button
          quiet
          label={t('strength.more')}
          disabled={stands === MOST}
          onPress={() => setStands(stands + 1)}
        />
        {notSent && <ErrorMessage>{t('strength.notSent')}</ErrorMessage>}
        <Button
          label={working ? t('common.working') : t('strength.send')}
          disabled={working}
          onPress={() => void send()}
        />
        <Button quiet label={t('strength.again')} disabled={working} onPress={start} />
        <Button quiet label={t('strength.discard')} disabled={working} onPress={back} />
      </Screen>
    );
  }
  if (step === 'sent') {
    const before = saved.at(-2);
    const change = before ? stands - before.stands : null;
    return (
      <Screen>
        <Title>
          {change === null
            ? t('strength.first')
            : Math.abs(change) < REAL_CHANGE
              ? t('strength.same')
              : t(change > 0 ? 'strength.moreThan' : 'strength.fewerThan', { count: Math.abs(change) })}
        </Title>
        <Bars checks={saved.slice(-5)} />
        {change !== null && change !== 0 && Math.abs(change) < REAL_CHANGE && (
          <Body>{t('strength.variation')}</Body>
        )}
        <Body>{t('strength.seen')}</Body>
        <Body>{t('strength.notDiagnosis')}</Body>
        <Button label={t('common.back')} onPress={back} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Title>{t('strength.title')}</Title>
      {!data && !error && <Loading />}
      <LoadProblem error={error} retry={() => void reload()} />
      {data && !data.isOn && <Body>{t('strength.off')}</Body>}
      {data?.isOn && (
        <>
          <Body>{t('strength.intro')}</Body>
          <Card>
            {(['chair', 'phone', 'someone', 'arms', 'stop'] as const).map((name, index) => (
              <Body key={name}>{`${index + 1}. ${t(`strength.steps.${name}`)}`}</Body>
            ))}
            <ErrorMessage>{t('exercise.placeholder')}</ErrorMessage>
          </Card>
          <Body>{t('strength.simulated')}</Body>
          <Button label={t('strength.start')} onPress={start} />
          {data.items.length > 0 && <Bars checks={data.items.slice(-5)} />}
        </>
      )}
      <Button quiet label={t('ask.unwell')} onPress={() => router.push('/discomfort')} />
      <Button quiet label={t('common.back')} onPress={back} />
    </Screen>
  );
}

function Bars({ checks }: { checks: StrengthCheck[] }) {
  const { t } = useTranslation();
  const most = Math.max(1, ...checks.map(({ stands }) => stands));
  return (
    <Card>
      <Body>{t('strength.history')}</Body>
      <View style={styles.bars}>
        {checks.map(({ id, stands, measuredAt }) => (
          <View
            key={id}
            style={styles.column}
            accessible
            accessibilityLabel={t('strength.bar', { day: dayOf(measuredAt), count: stands })}
          >
            <Text style={styles.value}>{stands}</Text>
            <View style={[styles.bar, { height: (stands / most) * 110 }]} />
            <Text style={styles.day}>{dayOf(measuredAt)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', gap: 8 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  bar: { width: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: '#008a80' },
  value: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  day: { color: colors.quiet, fontSize: 14, textAlign: 'center' },
});
