import { useTranslation } from 'react-i18next';
import { useSession } from '@/session/session';
import { Body, Card, Screen, Title } from '@/ui/components';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { state } = useSession();
  if (state.status !== 'signed-in') return null;

  return (
    <Screen>
      <Title>{t('home.greeting', { name: state.me.name })}</Title>
      <Card>
        <Title>{t('home.noProgramTitle')}</Title>
        <Body>{t('home.noProgramBody')}</Body>
      </Card>
    </Screen>
  );
}
