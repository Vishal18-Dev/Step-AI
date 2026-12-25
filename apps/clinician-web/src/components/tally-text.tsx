import type { Tally } from '@step-ai/contracts';
import { useTranslations } from 'next-intl';

const OTHERS = ['partially_completed', 'skipped', 'in_progress', 'missed'] as const;

/** Counts in words. Never a percentage or a color, because the clinician judges what is enough. */
export function TallyText({ tally }: { tally: Tally }) {
  const t = useTranslations('tally');
  if (tally.due === 0) return <span className="help">{t('nothingDue')}</span>;
  const others = OTHERS.filter((status) => tally[status] > 0);
  return (
    <>
      {t('completed', { count: tally.completed, due: tally.due })}
      {others.length > 0 && (
        <>
          <br />
          <span className="help">
            {others.map((status) => t(status, { count: tally[status] })).join(', ')}
          </span>
        </>
      )}
    </>
  );
}
