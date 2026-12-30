import type { Exercise } from '@step-ai/contracts';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';

function stateOf({ retired, approved, draft }: Exercise) {
  if (retired) return 'retired';
  if (!draft) return 'approved';
  if (!approved) return draft.status === 'in_review' ? 'inReview' : 'draft';
  return draft.status === 'in_review' ? 'approvedChangeInReview' : 'approvedChangeDrafted';
}

export default async function ExercisesPage() {
  const me = await requireClinician();
  const { items } = required(await (await serverApi()).GET('/api/v1/exercises'));
  const t = await getTranslations('exercises');
  const tProgram = await getTranslations('program');

  return (
    <DashboardPage
      signedInAs={me.name}
      title={t('title')}
      action={
        <Link className="button" href="/exercises/new">
          {t('add')}
        </Link>
      }
    >
      <p>{t('help')}</p>
      {items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('name')}</th>
                <th scope="col">{t('state')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((exercise) => (
                <tr key={exercise.id}>
                  <td>
                    <Link href={`/exercises/${exercise.id}`}>
                      {(exercise.approved ?? exercise.draft)?.name}
                    </Link>
                  </td>
                  <td>
                    {t(`states.${stateOf(exercise)}`)}
                    {(exercise.approved ?? exercise.draft)?.isPlaceholder && (
                      <span className="warning"> {tProgram('placeholder')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardPage>
  );
}
