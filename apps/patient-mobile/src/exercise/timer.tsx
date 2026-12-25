import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';
import { Body, Button, Card, Heading } from '@/ui/components';
import { colors } from '@/ui/theme';

/** Helps the patient keep time. It never records anything, also when it reaches zero. */
export function Timer({ label, seconds }: { label: string; seconds: number }) {
  const { t } = useTranslation();
  // Time counted before the last pause, and when counting last began.
  const [counted, setCounted] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  // Reads the clock instead of counting ticks, because phones stop ticks while the app is hidden.
  const elapsed = counted + (startedAt === null ? 0 : Math.max(0, now - startedAt));
  const left = Math.max(0, Math.ceil(seconds - elapsed / 1000));
  const isRunning = startedAt !== null && left > 0;

  useEffect(() => {
    if (!isRunning) return;
    const ticking = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(ticking);
  }, [isRunning]);

  const run = (from: number) => {
    const moment = Date.now();
    setCounted(from);
    setNow(moment);
    setStartedAt(moment);
  };
  const pause = () => {
    setCounted(elapsed);
    setStartedAt(null);
  };

  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <Card>
      <Heading>{label}</Heading>
      <Text
        accessibilityRole="timer"
        accessibilityLabel={t('timer.left', { count: left })}
        style={styles.clock}
      >
        {clock}
      </Text>
      {left === 0 && <Body>{t('timer.finished')}</Body>}
      {isRunning ? (
        <Button
          quiet
          label={t('timer.pause')}
          accessibilityLabel={t('timer.pauseNamed', { label })}
          onPress={pause}
        />
      ) : left === 0 ? (
        <Button
          quiet
          label={t('timer.again')}
          accessibilityLabel={t('timer.againNamed', { label })}
          onPress={() => run(0)}
        />
      ) : (
        <Button
          quiet
          label={t(elapsed > 0 ? 'timer.resume' : 'timer.start')}
          accessibilityLabel={t(elapsed > 0 ? 'timer.resumeNamed' : 'timer.startNamed', { label })}
          onPress={() => run(elapsed)}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  clock: { color: colors.ink, fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
