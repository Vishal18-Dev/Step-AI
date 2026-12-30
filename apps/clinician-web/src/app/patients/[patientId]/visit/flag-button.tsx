'use client';

import type { VisitSummaryLine } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function FlagButton({ patientId, line }: { patientId: string; line: VisitSummaryLine['line'] }) {
  const t = useTranslations('visit');
  const failed = useTranslations('common')('failed');
  const router = useRouter();
  async function flag() {
    const { data } = await browserApi.POST('/api/v1/patients/{patientId}/visit-summary/flags', {
      params: { path: { patientId } },
      body: { line },
    });
    router.refresh();
    return data ? null : failed;
  }
  return <ActionForm quiet submitLabel={t('wrong')} action={flag} />;
}
