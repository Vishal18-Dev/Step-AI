import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiFailure } from '@/api/client';
import { resetPassword } from '@/api/invitation-api';
import { MIN_PASSWORD_LENGTH } from '@/session/password';
import { Body, Button, ErrorMessage, NewPasswordField, Screen, TextField, Title } from '@/ui/components';

type Problem = 'code' | 'shortPassword' | 'tooManyAttempts' | 'unreachable' | 'failed';

function problemFrom({ error }: ApiFailure): Problem {
  if (error === 'refused') return 'code';
  return error === 'signedOut' ? 'failed' : error;
}

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState(false);
  const back = (
    <Button quiet={!done} label={t('resetPassword.back')} onPress={() => router.replace('/sign-in')} />
  );

  async function submit() {
    if (working) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setProblem('shortPassword');
      return;
    }
    setWorking(true);
    setProblem(null);
    const result = await resetPassword({ code, password });
    setWorking(false);
    if ('error' in result) setProblem(problemFrom(result));
    else setDone(true);
  }

  if (done) {
    return (
      <Screen>
        <Title>{t('resetPassword.title')}</Title>
        <Body>{t('resetPassword.done')}</Body>
        {back}
      </Screen>
    );
  }
  return (
    <Screen>
      <Title>{t('resetPassword.title')}</Title>
      <Body>{t('resetPassword.help')}</Body>
      <TextField
        label={t('resetPassword.code')}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
      />
      <NewPasswordField
        label={t('resetPassword.password')}
        showLabel={t('activate.showPassword')}
        hideLabel={t('activate.hidePassword')}
        value={password}
        onChangeText={setPassword}
      />
      {problem && <ErrorMessage>{t(`resetPassword.errors.${problem}`)}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('resetPassword.submit')}
        disabled={working || !code.trim() || !password}
        onPress={() => void submit()}
      />
      {back}
    </Screen>
  );
}
