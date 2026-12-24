'use client';

import type { ExerciseVersion } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

interface DraftProps {
  exerciseId: string;
  draft: ExerciseVersion;
  canApprove: boolean;
}

export function DraftActions({ exerciseId, draft, canApprove }: DraftProps) {
  const t = useTranslations('exercise');
  const common = useTranslations('common');
  const router = useRouter();
  const [discarding, setDiscarding] = useState(false);
  const params = { path: { exerciseId } };

  async function submit() {
    const { data } = await browserApi.POST('/api/v1/exercises/{exerciseId}/draft/submit', { params });
    if (!data) return common('failed');
    router.refresh();
    return null;
  }

  async function approve() {
    const { data, response } = await browserApi.POST('/api/v1/exercises/{exerciseId}/draft/approve', {
      params,
      body: { versionId: draft.id, revision: draft.revision },
    });
    if (!data && response.status !== 409) return common('failed');
    router.refresh();
    return data ? null : t('draftChanged');
  }

  async function discard() {
    const { data } = await browserApi.POST('/api/v1/exercises/{exerciseId}/draft/discard', { params });
    if (!data) return common('failed');
    if (draft.versionNumber === 1) router.push('/exercises');
    router.refresh();
    return null;
  }

  return (
    <div className="actions">
      {draft.status === 'draft' && <ActionForm submitLabel={t('submit')} action={submit} />}
      {draft.status === 'in_review' &&
        (canApprove ? (
          <ActionForm submitLabel={t('approve')} action={approve} />
        ) : (
          <p>{t('waitingForApproval')}</p>
        ))}
      {discarding ? (
        <ActionForm submitLabel={t('discardConfirm')} action={discard}>
          <p>{t('discardHelp')}</p>
        </ActionForm>
      ) : (
        <button type="button" className="quiet" onClick={() => setDiscarding(true)}>
          {t('discard')}
        </button>
      )}
    </div>
  );
}

export function RetirementButton({ exerciseId, retired }: { exerciseId: string; retired: boolean }) {
  const t = useTranslations('exercise');
  const common = useTranslations('common');
  const router = useRouter();

  async function change() {
    const { data } = await browserApi.PUT('/api/v1/exercises/{exerciseId}/retirement', {
      params: { path: { exerciseId } },
      body: { retired: !retired },
    });
    if (!data) return common('failed');
    router.refresh();
    return null;
  }

  return (
    <ActionForm submitLabel={retired ? t('restore') : t('retire')} action={change}>
      {!retired && <p className="help">{t('retireHelp')}</p>}
    </ActionForm>
  );
}
