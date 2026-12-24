import type { Progress, ProgressItem } from '@step-ai/contracts';
import { useTranslation } from 'react-i18next';
import { Body, Card, Heading } from '@/ui/components';

const FINISHED = ['completed', 'partially_completed', 'skipped'] as const;

/** Counts of what was recorded this week, with snacks apart from sessions. */
export function WeekSummary({ title, progress }: { title: string; progress: Progress }) {
  const { t } = useTranslation();
  const items = progress.days.flatMap((day) => day.items);

  const counts = (kind: ProgressItem['kind']) => {
    const ofKind = items.filter((item) => item.kind === kind);
    if (ofKind.length === 0) return null;
    const recorded = FINISHED.map((status) => ({
      status,
      count: ofKind.filter((item) => item.status === status).length,
    })).filter(({ count }) => count > 0);
    return (
      <Body key={kind}>
        {t(`week.${kind}`)}:{' '}
        {recorded.length === 0
          ? t('week.none')
          : recorded.map(({ status, count }) => t(`week.${status}`, { count })).join(', ')}
      </Body>
    );
  };

  return (
    <Card>
      <Heading>{title}</Heading>
      {items.length === 0 ? <Body>{t('week.nothingPlanned')}</Body> : [counts('session'), counts('snack')]}
    </Card>
  );
}
