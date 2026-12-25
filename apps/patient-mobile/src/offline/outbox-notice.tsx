import { useTranslation } from 'react-i18next';
import { Body, Button, ErrorMessage } from '@/ui/components';
import { useOutbox } from './outbox';

/** Says what has not reached the clinician, and what the server refused. Shows nothing otherwise. */
export function OutboxNotice({ isBrief = false }: { isBrief?: boolean }) {
  const { t } = useTranslation();
  const { waiting, refused, isStuck, sendNow, dismissRefused } = useOutbox();
  const about = (items: typeof refused) => [...new Set(items.map((item) => item.about))].join('; ');
  const answers = refused.filter(({ kind }) => kind !== 'discomfort');
  const reports = refused.filter(({ kind }) => kind === 'discomfort');
  return (
    <>
      {answers.length > 0 && <ErrorMessage>{t('outbox.refused', { about: about(answers) })}</ErrorMessage>}
      {reports.length > 0 && (
        <ErrorMessage>{t('outbox.refusedReport', { about: about(reports) })}</ErrorMessage>
      )}
      {refused.length > 0 && (
        <Button
          quiet
          label={t('outbox.dismiss')}
          onPress={() => void dismissRefused().catch(() => undefined)}
        />
      )}
      {waiting.length > 0 && isStuck && (
        <>
          <Body>{t('outbox.waiting', { count: waiting.length })}</Body>
          {!isBrief && <Body>{t('outbox.retries')}</Body>}
          {!isBrief && <Button quiet label={t('outbox.sendNow')} onPress={sendNow} />}
        </>
      )}
    </>
  );
}
