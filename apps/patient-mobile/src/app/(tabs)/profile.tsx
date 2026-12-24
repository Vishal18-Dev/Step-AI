import { useTranslation } from 'react-i18next';
import { useSession } from '@/session/session';
import { Body, Button, Card, Screen, Title } from '@/ui/components';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { state, signOut } = useSession();
  if (state.status !== 'signed-in') return null;

  return (
    <Screen>
      <Title>{t('tabs.profile')}</Title>
      <Card>
        <Body>{t('profile.name')}</Body>
        <Title>{state.me.name}</Title>
      </Card>
      <Button quiet label={t('profile.signOut')} onPress={() => void signOut()} />
    </Screen>
  );
}
