'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function StrengthSwitch({ patientId, isOn }: { patientId: string; isOn: boolean }) {
  const t = useTranslations('outcomes');
  const failed = useTranslations('common')('failed');
  const router = useRouter();
  async function change() {
    const { data } = await browserApi.POST('/api/v1/patients/{patientId}/strength-checks/switch', {
      params: { path: { patientId } },
      body: { on: !isOn },
    });
    router.refresh();
    return data ? null : failed;
  }
  return (
    <>
      <p>{t(isOn ? 'strengthOn' : 'strengthOff')}</p>
      <ActionForm quiet={isOn} submitLabel={t(isOn ? 'switchOff' : 'switchOn')} action={change} />
    </>
  );
}
