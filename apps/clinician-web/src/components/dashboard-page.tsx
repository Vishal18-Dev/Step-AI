import type { Me } from '@step-ai/contracts';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { SignOutButton } from './sign-out-button';

interface Props {
  me: Me;
  title: string;
  /** Sits beside the title, such as a link to add something. */
  action?: ReactNode;
  children: ReactNode;
}

export function DashboardPage({ me, title, action, children }: Props) {
  const t = useTranslations('app');
  return (
    <>
      <header className="top">
        <p>
          <strong>{t('name')}</strong> · {me.name}
        </p>
        <nav aria-label={t('sections')}>
          <Link href="/today">{t('today')}</Link>
          <Link href="/patients">{t('patients')}</Link>
          <Link href="/questions">{t('questions')}</Link>
          <Link href="/exercises">{t('exercises')}</Link>
          <Link href="/group-results">{t('groupResults')}</Link>
          {me.canApproveExercises && <Link href="/team">{t('team')}</Link>}
          <Link href="/account">{t('account')}</Link>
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
