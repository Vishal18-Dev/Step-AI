'use client';

import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm, Field, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

interface Invited {
  name: string;
  link: string;
  expiresAt: string;
}

export function InviteForm() {
  const t = useTranslations('team');
  const common = useTranslations('common');
  const format = useFormatter();
  const router = useRouter();
  const [invited, setInvited] = useState<Invited | null>(null);
  const [copied, setCopied] = useState(false);

  async function invite(form: FormData): Promise<string | null> {
    const name = textFrom(form, 'name').trim();
    const { data } = await browserApi.POST('/api/v1/team/invitations', { body: { name } });
    if (!data) return common('failed');
    setCopied(false);
    setInvited({
      name,
      link: `${window.location.origin}/join#${data.code}`,
      expiresAt: data.expiresAt,
    });
    router.refresh();
    return null;
  }

  return (
    <section className="panel">
      <h2>{t('inviteTitle')}</h2>
      <p>{t('inviteHelp')}</p>
      <ActionForm submitLabel={t('invite')} action={invite}>
        <Field label={t('name')} name="name" maxLength={120} />
      </ActionForm>
      {invited && (
        <div role="status" className="after-form">
          <strong>{t('linkFor', { name: invited.name })}</strong>
          <p className="link-to-copy">
            <code>{invited.link}</code>
          </p>
          <p>
            {t('linkHelp', {
              name: invited.name,
              date: format.dateTime(new Date(invited.expiresAt), { dateStyle: 'medium' }),
            })}
          </p>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              // If the browser refuses, the link is still there to select by hand.
              navigator.clipboard.writeText(invited.link).then(
                () => setCopied(true),
                () => undefined,
              );
            }}
          >
            {t(copied ? 'copied' : 'copy')}
          </button>
        </div>
      )}
    </section>
  );
}
