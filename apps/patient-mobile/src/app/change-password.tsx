import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChangePasswordError } from '@/api/session-api';
import { MIN_PASSWORD_LENGTH } from '@/session/password';
import { useSession } from '@/session/session';
import { Body, Button, ErrorMessage, NewPasswordField, Screen, TextField, Title } from '@/ui/components';

export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { changePassword } = useSession();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<ChangePasswordError | 'shortPassword' | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState(false);
  const back = <Button quiet={!done} label={t('changePassword.back')} onPress={() => router.back()} />;

  async function submit() {
    if (working) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setProblem('shortPassword');
      return;
    }
    setWorking(true);
    setProblem(null);
    const error = await changePassword(current, password).catch((): ChangePasswordError => 'failed');
    setWorking(false);
    if (error) setProblem(error);
    else setDone(true);
  }

  if (done) {
    return (
      <Screen>
        <Title>{t('changePassword.title')}</Title>
        <Body>{t('changePassword.done')}</Body>
        {back}
      </Screen>
    );
  }
  return (
    <Screen>
      <Title>{t('changePassword.title')}</Title>
      <Body>{t('changePassword.help')}</Body>
      <TextField
        label={t('changePassword.current')}
        value={current}
        onChangeText={setCurrent}
        autoCapitalize="none"
        autoComplete="current-password"
        secureTextEntry
        textContentType="password"
      />
      <NewPasswordField
        label={t('changePassword.password')}
        showLabel={t('activate.showPassword')}
        hideLabel={t('activate.hidePassword')}
        value={password}
        onChangeText={setPassword}
      />
      {problem && <ErrorMessage>{t(`changePassword.errors.${problem}`)}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('changePassword.submit')}
        disabled={working || !current || !password}
        onPress={() => void submit()}
      />
      {back}
    </Screen>
  );
}
