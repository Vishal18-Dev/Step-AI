'use client';

import type { PatientQuestion } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm, Field, TextAreaField, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';

export function ReplyForm({ question }: { question: PatientQuestion }) {
  const t = useTranslations('questions');
  const failed = useTranslations('common')('failed');
  const router = useRouter();
  const [suggests, setSuggests] = useState(false);

  async function send(form: FormData): Promise<string | null> {
    const { data, response } = await browserApi.POST(
      '/api/v1/patients/{patientId}/questions/{questionId}/reply',
      {
        params: { path: { patientId: question.patientId, questionId: question.id } },
        body: {
          reply: textFrom(form, 'reply'),
          suggestAs: suggests
            ? { question: textFrom(form, 'question'), meaning: textFrom(form, 'meaning') }
            : null,
        },
      },
    );
    if (!data) return response.status === 409 ? t('alreadyReplied') : failed;
    router.refresh();
    return null;
  }

  return (
    <ActionForm submitLabel={t('send')} action={send}>
      <TextAreaField label={t('reply')} name="reply" rows={3} maxLength={2000} />
      <label className="check">
        <input type="checkbox" checked={suggests} onChange={() => setSuggests(!suggests)} />
        <span>
          {t('suggest')}
          <br />
          <span className="help">{t('suggestHelp')}</span>
        </span>
      </label>
      {suggests && (
        <>
          <Field label={t('suggestQuestion')} name="question" maxLength={500} defaultValue={question.text} />
          <Field label={t('suggestMeaning')} help={t('suggestMeaningHelp')} name="meaning" maxLength={500} />
        </>
      )}
    </ActionForm>
  );
}
