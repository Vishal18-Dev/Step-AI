import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SignInError } from '@/api/session-api';
import { useSession } from '@/session/session';
import { Body, Button, ErrorMessage, Screen, TextField, Title } from '@/ui/components';

export default function SignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<SignInError | null>(null);
  const [working, setWorking] = useState(false);

  async function submit() {
    if (working) return;
    setWorking(true);
    setError(null);
    const problem = await signIn(email.trim(), password).catch((): SignInError => 'failed');
    // On success this screen is replaced, so there is nothing left to update.
    if (problem) {
      setError(problem);
      setWorking(false);
    }
  }

  return (
    <Screen>
      <Title>{t('signIn.title')}</Title>
      <Body>{t('signIn.help')}</Body>
      <TextField
        label={t('signIn.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        inputMode="email"
        textContentType="username"
      />
      <TextField
        label={t('signIn.password')}
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoComplete="current-password"
        secureTextEntry
        textContentType="password"
        onSubmitEditing={() => void submit()}
      />
      {error && <ErrorMessage>{t(`signIn.errors.${error}`)}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('signIn.submit')}
        disabled={working || !email || !password}
        onPress={() => void submit()}
      />
      <Button quiet label={t('signIn.forgot')} onPress={() => router.push('/reset-password')} />
      <Button quiet label={t('signIn.haveInvitation')} onPress={() => router.replace('/activate')} />
    </Screen>
  );
}
