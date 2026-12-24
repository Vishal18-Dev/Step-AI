'use client';

import { useTranslations } from 'next-intl';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations('common');
  return (
    <main className="card">
      <h1>{t('failed')}</h1>
      <button type="button" onClick={reset}>
        {t('retry')}
      </button>
    </main>
  );
}
