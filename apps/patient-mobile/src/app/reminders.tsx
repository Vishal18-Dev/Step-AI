import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { moveTime, type ReminderSettings } from '@/reminders/plan';
import { useReminders } from '@/reminders/reminders';
import { Body, Button, Card, Choice, ErrorMessage, Heading, Screen, Title } from '@/ui/components';
import { timeOf } from '@/ui/dates';

export default function RemindersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { settings, permission, change } = useReminders();
  const [hasFailed, setHasFailed] = useState(false);
  const isOn = settings.sessions || settings.snacks;

  const save = (next: ReminderSettings) => {
    setHasFailed(false);
    change(next).catch(() => setHasFailed(true));
  };
  const time = (name: 'sessionTime' | 'from' | 'to') => (
    <Card>
      <Heading>{t(`reminders.${name}`)}</Heading>
      <Body>{timeOf(settings[name])}</Body>
      <Button
        quiet
        label={t('reminders.earlier')}
        accessibilityLabel={t('reminders.earlierNamed', { name: t(`reminders.${name}`) })}
        onPress={() => save(moveTime(settings, name, -1))}
      />
      <Button
        quiet
        label={t('reminders.later')}
        accessibilityLabel={t('reminders.laterNamed', { name: t(`reminders.${name}`) })}
        onPress={() => save(moveTime(settings, name, 1))}
      />
    </Card>
  );

  return (
    <Screen>
      <Title>{t('reminders.title')}</Title>
      <Body>{t('reminders.help')}</Body>
      {permission === 'unavailable' && <Body>{t('reminders.unavailable')}</Body>}
      {isOn && permission === 'denied' && (
        <>
          <ErrorMessage>{t('reminders.denied')}</ErrorMessage>
          <Button quiet label={t('reminders.openSettings')} onPress={() => void Linking.openSettings()} />
        </>
      )}
      {hasFailed && <ErrorMessage>{t('reminders.failed')}</ErrorMessage>}
      <Choice
        kind="checkbox"
        label={t('reminders.sessions')}
        selected={settings.sessions}
        onPress={() => save({ ...settings, sessions: !settings.sessions })}
      />
      {settings.sessions && time('sessionTime')}
      <Choice
        kind="checkbox"
        label={t('reminders.snacks')}
        selected={settings.snacks}
        onPress={() => save({ ...settings, snacks: !settings.snacks })}
      />
      {settings.snacks && <Body>{t('reminders.snacksHelp')}</Body>}
      {isOn && (
        <>
          {time('from')}
          {time('to')}
          <Body>{t('reminders.keepOpening')}</Body>
        </>
      )}
      <Button
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.dismissTo('/profile'))}
      />
    </Screen>
  );
}
