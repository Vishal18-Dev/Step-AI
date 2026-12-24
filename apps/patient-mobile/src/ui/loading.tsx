import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import type { ApiFailure } from '@/api/client';
import { Button, ErrorMessage } from './components';
import { colors } from './theme';

export function Loading() {
  const { t } = useTranslation();
  return <ActivityIndicator size="large" color={colors.accent} accessibilityLabel={t('common.working')} />;
}

/** Shows why something could not be read, with a way to try again. Shows nothing without an error. */
export function LoadProblem({ error, retry }: { error: ApiFailure['error'] | null; retry: () => void }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <>
      <ErrorMessage>{t(error === 'unreachable' ? 'errors.unreachable' : 'errors.failed')}</ErrorMessage>
      <Button quiet label={t('common.retry')} onPress={retry} />
    </>
  );
}
