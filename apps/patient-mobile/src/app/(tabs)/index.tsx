import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { useToday } from '@/exercise/use-today';
import { useSession } from '@/session/session';
import { Body, Button, Card, ErrorMessage, Screen, Title } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function HomeScreen() {
  const { state } = useSession();
  if (state.status !== 'signed-in' || !state.me.patientId) return null;
  return <Home name={state.me.name} patientId={state.me.patientId} />;
}

function Home({ name, patientId }: { name: string; patientId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { today, error, reload } = useToday(patientId);

  return (
    <Screen>
      <Title>{t('home.greeting', { name })}</Title>
      {!today && !error && (
        <ActivityIndicator size="large" color={colors.accent} accessibilityLabel={t('common.working')} />
      )}
      {error && (
        <>
          <ErrorMessage>{t(error === 'unreachable' ? 'errors.unreachable' : 'errors.failed')}</ErrorMessage>
          <Button quiet label={t('common.retry')} onPress={() => void reload()} />
        </>
      )}
      {today && !today.program && (
        <Card>
          <Title>{t('home.noProgramTitle')}</Title>
          <Body>{t('home.noProgramBody')}</Body>
        </Card>
      )}
      {today?.program && today.sessions.length === 0 && (
        <Card>
          <Title>{t('home.nothingTodayTitle')}</Title>
          <Body>{t('home.nothingTodayBody')}</Body>
        </Card>
      )}
      {today?.sessions.map(({ prescribed, performed }) => (
        <Card key={prescribed.id}>
          <Body>{t('home.today')}</Body>
          <Title>{prescribed.name}</Title>
          <Body>{t('home.exerciseCount', { count: prescribed.exercises.length })}</Body>
          {performed?.submittedAt ? (
            <Body>{t(`status.${performed.status}`)}</Body>
          ) : (
            <Button
              label={performed ? t('home.continue') : t('home.open')}
              onPress={() =>
                router.push({ pathname: '/session/[sessionId]', params: { sessionId: prescribed.id } })
              }
            />
          )}
        </Card>
      ))}
    </Screen>
  );
}
