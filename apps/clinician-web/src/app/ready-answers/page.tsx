import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { AnswerList } from './answer-list';

export default async function ReadyAnswersPage() {
  const me = await requireClinician();
  const { items } = required(await (await serverApi()).GET('/api/v1/ready-answers'));
  const t = await getTranslations('readyAnswers');
  return (
    <DashboardPage me={me} title={t('title')}>
      <p>
        <Link href="/questions">{t('back')}</Link>
      </p>
      <p>{t('help')}</p>
      <AnswerList answers={items} isLead={me.canApproveExercises} />
    </DashboardPage>
  );
}
