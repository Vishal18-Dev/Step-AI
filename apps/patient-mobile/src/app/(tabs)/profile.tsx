import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useOutbox } from '@/offline/outbox';
import { OutboxNotice } from '@/offline/outbox-notice';
import { useSession } from '@/session/session';
import { useSetup } from '@/session/setup';
import { Body, Button, Card, Heading, Screen, Title } from '@/ui/components';
import { WordingSections } from '@/ui/wording-sections';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signOut } = useSession();
  const { state } = useSetup();
  const { waiting, refused } = useOutbox();
  if (state.status !== 'ready') return null;
  const { onboarding, wording } = state;

  return (
    <Screen>
      <Title>{t('tabs.profile')}</Title>
      <Card>
        <Body>{t('profile.nameIs', { name: onboarding.displayName })}</Body>
        <Body>{t('profile.timezoneIs', { timezone: onboarding.timezone })}</Body>
        {onboarding.clinicians.length > 0 && (
          <Body>{t('profile.clinicianIs', { names: onboarding.clinicians.join(', ') })}</Body>
        )}
      </Card>
      <Button quiet label={t('reminders.title')} onPress={() => router.push('/reminders')} />
      <Button quiet label={t('changePassword.title')} onPress={() => router.push('/change-password')} />
      <Card>
        <Heading>{t('welcome.privacy')}</Heading>
        <WordingSections sections={wording.privacy.sections} isReviewed={wording.isReviewed} />
      </Card>
      <Card>
        <Heading>{t('outbox.title')}</Heading>
        {waiting.length === 0 && refused.length === 0 && <Body>{t('outbox.allSent')}</Body>}
        <OutboxNotice />
        {waiting.length > 0 && <Body>{t('outbox.signOut')}</Body>}
      </Card>
      <Button quiet label={t('profile.signOut')} onPress={() => void signOut()} />
    </Screen>
  );
}
