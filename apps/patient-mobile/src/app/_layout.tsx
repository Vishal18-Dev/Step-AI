import '@/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import type { ApiFailure } from '@/api/client';
import { OutboxProvider } from '@/offline/outbox';
import { cancelReminders } from '@/reminders/notifications';
import { RemindersProvider } from '@/reminders/reminders';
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

  const isSignedOut = state.status === 'signed-out';

  // Reminders belong to the patient who asked for them, not to the phone.
  useEffect(() => {
    if (isSignedOut) void cancelReminders().catch(() => undefined);
  }, [isSignedOut]);

  if (state.status === 'loading') return <Waiting />;
  if (state.status === 'unreachable') return <Unavailable error="unreachable" retry={retry} />;
  if (patientId) {
    return (
      <OutboxProvider key={patientId} patientId={patientId}>
        <SetupProvider patientId={patientId}>
          <SignedIn patientId={patientId} />
        </SetupProvider>
      </OutboxProvider>
    );
  }
  return <Screens show="signed-out" />;
}

function SignedIn({ patientId }: { patientId: string }) {
  const { state, retry } = useSetup();
  if (state.status === 'loading') return <Waiting />;
  if (state.status === 'unavailable') return <Unavailable error={state.error} retry={retry} />;
  if (!state.onboarding.privacyAccepted) return <Screens show="welcome" />;
  return (
    <RemindersProvider patientId={patientId} timezone={state.onboarding.timezone}>
      <Screens show="app" />
    </RemindersProvider>
  );
}

function Screens({ show }: { show: 'signed-out' | 'welcome' | 'app' }) {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={show === 'app'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="session/[sessionId]" />
        <Stack.Screen name="exercise/[exerciseId]" />
        <Stack.Screen name="discomfort" />
        <Stack.Screen name="ask" />
        <Stack.Screen name="questions" />
        <Stack.Screen name="strength-check" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="change-password" />
      </Stack.Protected>
      <Stack.Protected guard={show === 'welcome'}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Protected guard={show === 'signed-out'}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="activate" />
        <Stack.Screen name="reset-password" />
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
