'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function ReviewReportButton({ patientId, reportId }: { patientId: string; reportId: string }) {
  const t = useTranslations();
  const router = useRouter();

  async function review(): Promise<string | null> {
    const { data } = await browserApi.POST(
      '/api/v1/patients/{patientId}/discomfort-reports/{reportId}/review',
      { params: { path: { patientId, reportId } } },
    );
    if (!data) return t('common.failed');
    router.refresh();
    return null;
  }

  return <ActionForm submitLabel={t('discomfort.markReviewed')} action={review} />;
}
