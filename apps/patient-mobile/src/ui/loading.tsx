import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import type { ApiFailure } from '@/api/client';
import { Body, Button, ErrorMessage } from './components';
import { timeAndDayOf } from './dates';
import { colors } from './theme';

export function Loading() {
  const { t } = useTranslation();
  return <ActivityIndicator size="large" color={colors.accent} accessibilityLabel={t('common.working')} />;
}

interface LoadProblemProps {
  error: ApiFailure['error'] | null;
  /** Set when an earlier copy is shown instead. */
  savedAt?: string;
  retry: () => void;
}

/** Shows why something could not be read, with a way to try again. Shows nothing when all is well. */
export function LoadProblem({ error, savedAt, retry }: LoadProblemProps) {
  const { t } = useTranslation();
  if (!error && savedAt) {
    return (
      <>
        <Body>{t('errors.showingCopy', { moment: timeAndDayOf(savedAt) })}</Body>
        <Button quiet label={t('common.retry')} onPress={retry} />
      </>
    );
  }
  if (!error) return null;
  return (
    <>
      <ErrorMessage>{t(error === 'unreachable' ? 'errors.unreachable' : 'errors.failed')}</ErrorMessage>
      <Button quiet label={t('common.retry')} onPress={retry} />
    </>
  );
}
