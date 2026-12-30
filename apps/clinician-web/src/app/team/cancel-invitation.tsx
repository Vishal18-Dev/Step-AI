'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function CancelInvitation({ id, name }: { id: string; name: string }) {
  const t = useTranslations('team');
  const common = useTranslations('common');
  const router = useRouter();

  async function cancel(): Promise<string | null> {
    const { data } = await browserApi.POST('/api/v1/team/invitations/{invitationId}/revoke', {
      params: { path: { invitationId: id } },
    });
    router.refresh();
    return data ? null : common('failed');
  }

  return <ActionForm quiet submitLabel={t('cancelFor', { name })} action={cancel} />;
}
