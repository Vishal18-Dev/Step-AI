import '@/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ApiFailure } from '@/api/client';
import { OutboxProvider } from '@/offline/outbox';
import { SessionProvider, usePatientId, useSession } from '@/session/session';
import { SetupProvider, useSetup } from '@/session/setup';
import { Screen } from '@/ui/components';
import { Loading, LoadProblem } from '@/ui/loading';

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Navigator />
    </SessionProvider>
  );
}

function Navigator() {
  const { state, retry } = useSession();
  const patientId = usePatientId();

  if (state.status === 'loading') return <Waiting />;
  if (state.status === 'unreachable') return <Unavailable error="unreachable" retry={retry} />;
  if (patientId) {
    return (
      <OutboxProvider key={patientId} patientId={patientId}>
        <SetupProvider patientId={patientId}>
          <SignedIn />
        </SetupProvider>
      </OutboxProvider>
    );
  }
  return <Screens show="signed-out" />;
}

function SignedIn() {
  const { state, retry } = useSetup();
  if (state.status === 'loading') return <Waiting />;
  if (state.status === 'unavailable') return <Unavailable error={state.error} retry={retry} />;
  return <Screens show={state.onboarding.privacyAccepted ? 'app' : 'welcome'} />;
}

function Screens({ show }: { show: 'signed-out' | 'welcome' | 'app' }) {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={show === 'app'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="session/[sessionId]" />
        <Stack.Screen name="exercise/[exerciseId]" />
        <Stack.Screen name="discomfort" />
      </Stack.Protected>
      <Stack.Protected guard={show === 'welcome'}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Protected guard={show === 'signed-out'}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="activate" />
      </Stack.Protected>
    </Stack>
  );
}

function Waiting() {
  return (
    <Screen>
      <Loading />
    </Screen>
  );
}

function Unavailable({ error, retry }: { error: ApiFailure['error']; retry: () => void }) {
  return (
    <Screen>
      <LoadProblem error={error} retry={retry} />
    </Screen>
  );
}
