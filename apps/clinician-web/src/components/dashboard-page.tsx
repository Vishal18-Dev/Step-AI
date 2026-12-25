import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { SignOutButton } from './sign-out-button';

interface Props {
  signedInAs: string;
  title: string;
  /** Sits beside the title, such as a link to add something. */
  action?: ReactNode;
  children: ReactNode;
}

export function DashboardPage({ signedInAs, title, action, children }: Props) {
  const t = useTranslations('app');
  return (
    <>
      <header className="top">
        <p>
          <strong>{t('name')}</strong> · {signedInAs}
        </p>
        <nav aria-label={t('sections')}>
          <Link href="/patients">{t('patients')}</Link>
          <Link href="/exercises">{t('exercises')}</Link>
        </nav>
        <SignOutButton />
      </header>
      <main className="content">
        <div className="title-row">
          <h1>{title}</h1>
          {action}
        </div>
        {children}
      </main>
    </>
  );
}
