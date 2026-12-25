import type { ExerciseVersion } from '@step-ai/contracts';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { ExerciseMediaView } from '../exercise-media-view';
import { DraftActions, RetirementButton } from './exercise-actions';

export default async function ExercisePage({ params }: PageProps<'/exercises/[exerciseId]'>) {
  const me = await requireClinician();
  const { exerciseId } = await params;
  const { approved, draft, retired } = required(
    await (await serverApi()).GET('/api/v1/exercises/{exerciseId}', { params: { path: { exerciseId } } }),
  );
  const t = await getTranslations('exercise');
  const format = await getFormatter();

  return (
    <DashboardPage
      signedInAs={me.name}
      title={(approved ?? draft)?.name ?? ''}
      action={
        <Link className="button" href={`/exercises/${exerciseId}/edit`}>
          {draft ? t('editDraft') : t('change')}
        </Link>
      }
    >
      <p>
        <Link href="/exercises">{t('back')}</Link>
      </p>
      {retired && <p className="warning">{t('retired')}</p>}

      {draft && (
        <section className="panel">
          <h2>{draft.status === 'in_review' ? t('inReviewTitle') : t('draftTitle')}</h2>
          <p>{approved ? t('draftOfApproved') : t('draftOfNew')}</p>
          <Content version={draft} />
          <DraftActions exerciseId={exerciseId} draft={draft} canApprove={me.canApproveExercises} />
        </section>
      )}

      {approved && (
        <section className="panel">
          <h2>{t('approvedTitle')}</h2>
          {approved.approvedBy && approved.approvedAt && (
            <p>
              {t('approvedBy', {
                name: approved.approvedBy,
                date: format.dateTime(new Date(approved.approvedAt), { dateStyle: 'medium' }),
              })}
            </p>
          )}
          <Content version={approved} />
          {me.canApproveExercises && <RetirementButton exerciseId={exerciseId} retired={retired} />}
        </section>
      )}
    </DashboardPage>
  );
}

async function Content({ version }: { version: ExerciseVersion }) {
  const t = await getTranslations('exercise');
  return (
    <>
      {version.isPlaceholder && <p className="warning">{t('placeholder')}</p>}
      <dl>
        <dt>{t('name')}</dt>
        <dd>{version.name}</dd>
        <dt>{t('instructions')}</dt>
        <dd className="written">{version.instructions}</dd>
        <dt>{t('precautions')}</dt>
        <dd className="written">{version.precautions ?? t('noPrecautions')}</dd>
        {version.media && (
          <>
            <dt>{t('media')}</dt>
            <dd>
              <ExerciseMediaView media={version.media} />
              {version.media.description}
            </dd>
          </>
        )}
        {version.writtenBy && (
          <>
            <dt>{t('writtenBy')}</dt>
            <dd>{version.writtenBy}</dd>
          </>
        )}
      </dl>
    </>
  );
}
