import type { PatientQuestion } from '@step-ai/contracts';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/components/dashboard-page';
import { LocalTime } from '@/components/local-time';
import { requireClinician, required, serverApi } from '@/lib/server-api';
import { ReplyForm } from './reply-form';

export default async function QuestionsPage() {
  const me = await requireClinician();
  const { items } = required(await (await serverApi()).GET('/api/v1/questions'));
  const t = await getTranslations('questions');
  const waiting = items.filter(({ reply }) => !reply);
  const replied = items.filter(({ reply }) => reply);
  return (
    <DashboardPage
      me={me}
      title={t('title')}
      action={
        <Link className="button quiet" href="/ready-answers">
          {t('readyAnswers')}
        </Link>
      }
    >
      <p>{t('manual')}</p>
      <section>
        <h2>{t('waiting')}</h2>
        {waiting.length === 0 ? <p>{t('noneWaiting')}</p> : <QuestionCards questions={waiting} />}
      </section>
      {replied.length > 0 && (
        <section>
          <h2>{t('replied')}</h2>
          <QuestionCards questions={replied} />
        </section>
      )}
    </DashboardPage>
  );
}

function QuestionCards({ questions }: { questions: PatientQuestion[] }) {
  const t = useTranslations('questions');
  return (
    <div className="stack">
      {questions.map((question) => (
        <article key={question.id} className="panel" aria-label={question.text}>
          <h3>
            <Link href={`/patients/${question.patientId}`}>{question.patientName}</Link>
          </h3>
          <blockquote>{question.text}</blockquote>
          <dl className="facts">
            <div>
              <dt>{t('asked')}</dt>
              <dd>
                <LocalTime at={question.askedAt} />
              </dd>
            </div>
            <div>
              <dt>{t('exercise')}</dt>
              <dd>{question.exercise ?? t('noExercise')}</dd>
            </div>
            <div>
              <dt>{t('whyTitle')}</dt>
              <dd>{t(`why.${question.reason}`, { detail: question.needsPhysio ?? '' })}</dd>
            </div>
            {question.shownAnswer && (
              <div>
                <dt>{t('shown')}</dt>
                <dd>{question.shownAnswer}</dd>
              </div>
            )}
          </dl>
          {question.reply ? (
            <div>
              <strong>{t('repliedBy', { name: question.reply.by })}</strong>
              <p className="written">{question.reply.text}</p>
              <p className="help">{t(question.reply.seen ? 'seen' : 'notSeen')}</p>
            </div>
          ) : (
            <ReplyForm question={question} />
          )}
        </article>
      ))}
    </div>
  );
}
