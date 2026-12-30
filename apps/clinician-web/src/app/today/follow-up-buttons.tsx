'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

interface Props {
  patientId: string;
  /** Discomfort reports that nobody has reviewed. */
  reportIds: string[];
  hasMissed: boolean;
}

export function FollowUpButtons({ patientId, reportIds, hasMissed }: Props) {
  const t = useTranslations('todayList');
  const failed = useTranslations('common')('failed');
  const router = useRouter();

  const followUp = (kind: 'message' | 'spoke') => async () => {
    const { data } = await browserApi.POST('/api/v1/patients/{patientId}/follow-ups', {
      params: { path: { patientId } },
      body: { kind },
    });
    router.refresh();
    return data ? null : failed;
  };
  async function reviewReports() {
    for (const reportId of reportIds) {
      const { data } = await browserApi.POST(
        '/api/v1/patients/{patientId}/discomfort-reports/{reportId}/review',
        { params: { path: { patientId, reportId } } },
      );
      if (!data) return failed;
    }
    router.refresh();
    return null;
  }

  return (
    <>
      {reportIds.length > 0 && <ActionForm submitLabel={t('followedUp')} action={reviewReports} />}
      {hasMissed && (
        <>
          <ActionForm submitLabel={t('help')} action={followUp('message')} />
          <ActionForm quiet submitLabel={t('spoke')} action={followUp('spoke')} />
        </>
      )}
    </>
  );
}
