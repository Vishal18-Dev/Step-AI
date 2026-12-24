import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

export function CardPage({ title, children }: { title: string; children: ReactNode }) {
  const t = useTranslations('app');
  return (
    <main className="card">
      <p className="product">
        {t('name')} · {t('area')}
      </p>
      <h1>{title}</h1>
      {children}
    </main>
  );
}
