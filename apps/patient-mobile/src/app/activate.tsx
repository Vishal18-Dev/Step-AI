import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiFailure } from '@/api/client';
import { activateAccount } from '@/api/invitation-api';
import { useSession } from '@/session/session';
import { Body, Button, ErrorMessage, Screen, TextField, Title } from '@/ui/components';

const MIN_PASSWORD_LENGTH = 12;
type Problem = 'invitation' | 'emailInUse' | 'shortPassword' | 'tooManyAttempts' | 'unreachable' | 'failed';

function problemFrom(failure: ApiFailure): Problem {
  if (failure.error === 'refused') return failure.code === 'EMAIL_IN_USE' ? 'emailInUse' : 'invitation';
  return failure.error === 'signedOut' ? 'failed' : failure.error;
}

export default function ActivateScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signIn } = useSession();
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [working, setWorking] = useState(false);

  async function submit() {
    if (working) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setProblem('shortPassword');
      return;
    }
    setWorking(true);
    setProblem(null);
    const account = { code, email: email.trim(), password };
    const result = await activateAccount(account);
    if ('error' in result) {
      setProblem(problemFrom(result));
      setWorking(false);
      return;
    }
    // On success this screen is replaced. If only the sign-in failed, the account still exists.
    if (await signIn(account.email, password).catch(() => 'failed')) router.replace('/sign-in');
  }

  return (
    <Screen>
      <Title>{t('activate.title')}</Title>
      <Body>{t('activate.help')}</Body>
      <TextField
        label={t('activate.code')}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
      />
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
        label={t('activate.password')}
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry={!showPassword}
        textContentType="newPassword"
      />
      <Button
        quiet
        label={showPassword ? t('activate.hidePassword') : t('activate.showPassword')}
        onPress={() => setShowPassword(!showPassword)}
      />
      {problem && <ErrorMessage>{t(`activate.errors.${problem}`)}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('activate.submit')}
        disabled={working || !code.trim() || !email.trim() || !password}
        onPress={() => void submit()}
      />
      <Button quiet label={t('activate.haveAccount')} onPress={() => router.replace('/sign-in')} />
    </Screen>
  );
}
