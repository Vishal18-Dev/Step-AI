import '@/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { SessionProvider, useSession } from '@/session/session';
import { Body, Button, Screen } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Navigator />
    </SessionProvider>
  );
}

function Navigator() {
  const { t } = useTranslation();
  const { state, retry } = useSession();

  if (state.status === 'loading') {
    return (
      <Screen>
        <ActivityIndicator size="large" color={colors.accent} accessibilityLabel={t('common.working')} />
      </Screen>
    );
  }
  if (state.status === 'unreachable') {
    return (
      <Screen>
        <Body>{t('errors.unreachable')}</Body>
        <Button label={t('common.retry')} onPress={retry} />
      </Screen>
    );
  }

  const signedIn = state.status === 'signed-in';
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="session/[sessionId]" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="activate" />
      </Stack.Protected>
    </Stack>
  );
}
