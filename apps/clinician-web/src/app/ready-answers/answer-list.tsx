'use client';

import type { ReadyAnswer } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function AnswerList({ answers, isLead }: { answers: ReadyAnswer[]; isLead: boolean }) {
  const t = useTranslations('readyAnswers');
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const found = answers.filter(({ question, answer, needsPhysio }) =>
    [question, answer, needsPhysio].some((text) => text?.toLowerCase().includes(words)),
  );
  const suggested = found.filter(({ status }) => status === 'suggested');
  const approved = found.filter(({ status }) => status === 'approved');
  const groups = [
    ['approved', approved.filter(({ answer }) => answer !== null)],
    ['forPhysio', approved.filter(({ answer }) => answer === null)],
  ] as const;

  return (
    <>
      <label>
        {t('search')}
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <section>
        <h2>{t('suggested')}</h2>
        {!isLead && <p className="help">{t('leadOnly')}</p>}
        {suggested.length === 0 ? (
          <p>{t(words ? 'none' : 'noneSuggested')}</p>
        ) : (
          <div className="stack">
            {suggested.map((answer) => (
              <Answer key={answer.id} answer={answer}>
                {isLead && <Decision answer={answer} />}
              </Answer>
            ))}
          </div>
        )}
      </section>
      {groups.map(([name, items]) => (
        <section key={name}>
          <h2>{t(name)}</h2>
          <p className="help">{t('count', { count: items.length })}</p>
          <div className="stack">
            {items.map((answer) => (
              <Answer key={answer.id} answer={answer} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function Answer({ answer, children }: { answer: ReadyAnswer; children?: React.ReactNode }) {
  const t = useTranslations('readyAnswers');
  return (
    <article className="panel">
      <h3>{answer.question}</h3>
      <p>{answer.answer ?? answer.needsPhysio}</p>
      {answer.source && <p className="help">{t('source', { source: answer.source })}</p>}
      {answer.suggestedBy && <p className="help">{t('suggestedBy', { name: answer.suggestedBy })}</p>}
      {answer.isPlaceholder && <p className="warning">{t('unreviewed')}</p>}
      {children}
    </article>
  );
}

function Decision({ answer }: { answer: ReadyAnswer }) {
  const t = useTranslations('readyAnswers');
  const failed = useTranslations('common')('failed');
  const router = useRouter();
  const decide = (approve: boolean) => async () => {
    const { data } = await browserApi.POST('/api/v1/ready-answers/{answerId}/decision', {
      params: { path: { answerId: answer.id } },
      body: { approve },
    });
    router.refresh();
    return data ? null : failed;
  };
  return (
    <div className="actions">
      <ActionForm submitLabel={t('approve')} action={decide(true)} />
      <ActionForm quiet submitLabel={t('decline')} action={decide(false)} />
    </div>
  );
}
