'use client';

import type { ExerciseChoice, Program } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';
import { ProgramSummary } from '../program-summary';
import {
  copySession,
  draftFrom,
  type DraftProblem,
  emptySession,
  problemsIn,
  type ProgramDraft,
  type SessionDraft,
  toRequest,
} from './program-draft';
import { SessionEditor } from './session-editor';

interface Props {
  patientId: string;
  patientName: string;
  /** The version the patient follows now. */
  currentVersionId: string | null;
  /** The program to start writing from, if any. */
  startFrom: Program | null;
  keepStart: boolean;
  choices: ExerciseChoice[];
}

/** Write, then review, then publish. Nothing is saved before it is published. */
export function ProgramBuilder(props: Props) {
  const { patientId, patientName, currentVersionId, startFrom, keepStart, choices } = props;
  const t = useTranslations('builder');
  const common = useTranslations('common');
  const router = useRouter();
  const [draft, setDraft] = useState<ProgramDraft>(() => draftFrom(startFrom, keepStart));
  const [reviewing, setReviewing] = useState(false);
  const [problems, setProblems] = useState<DraftProblem[]>([]);
  const [unsaved, setUnsaved] = useState(false);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  function change(changes: Partial<ProgramDraft>) {
    setDraft({ ...draft, ...changes });
    setUnsaved(true);
  }
  const changeSession = (key: string, changes: Partial<SessionDraft>) =>
    change({
      sessions: draft.sessions.map((session) => (session.key === key ? { ...session, ...changes } : session)),
    });

  /** Sessions that ran to the last week keep doing so when the program gets longer or shorter. */
  function changeWeeks(weeks: string) {
    change({
      weeks,
      sessions: draft.sessions.map((session) =>
        session.toWeek === draft.weeks ? { ...session, toWeek: weeks } : session,
      ),
    });
  }

  function review() {
    const found = problemsIn(draft, choices);
    setProblems(found);
    if (found.length > 0) return;
    setReviewing(true);
    window.scrollTo(0, 0);
  }

  async function publish(): Promise<string | null> {
    const { data, error, response } = await browserApi.POST('/api/v1/patients/{patientId}/program/versions', {
      params: { path: { patientId } },
      body: toRequest(draft, choices, currentVersionId),
    });
    if (response.status === 409) {
      return error?.error.code === 'PROGRAM_CHANGED' ? t('programChanged') : t('exerciseChanged');
    }
    if (!data) return common('failed');
    setUnsaved(false);
    router.push(`/patients/${patientId}`);
    router.refresh();
    return null;
  }

  if (reviewing) {
    const request = toRequest(draft, choices, currentVersionId);
    const byVersion = new Map(choices.map((choice) => [choice.versionId, choice]));
    return (
      <>
        <h2>{t('reviewTitle', { name: patientName })}</h2>
        <ProgramSummary
          program={{
            ...request,
            sessions: request.sessions.map((session) => ({
              ...session,
              exercises: session.exercises.map((exercise) => ({
                ...exercise,
                name: byVersion.get(exercise.exerciseVersionId)?.name ?? '',
                isPlaceholder: byVersion.get(exercise.exerciseVersionId)?.isPlaceholder ?? false,
              })),
            })),
          }}
        />
        {currentVersionId && <p>{t('reviewReplaces')}</p>}
        <div className="actions">
          <ActionForm submitLabel={t('publish')} action={publish} />
          <button type="button" className="quiet" onClick={() => setReviewing(false)}>
            {t('keepEditing')}
          </button>
        </div>
      </>
    );
  }

  return (
    <form
      className="wide"
      onSubmit={(event) => {
        event.preventDefault();
        review();
      }}
    >
      <div className="field-grid">
        <label>
          {t('name')}
          <input
            required
            maxLength={120}
            value={draft.name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>
        <label>
          {t('startsOn')}
          <input
            type="date"
            required
            value={draft.startsOn}
            onChange={(event) => change({ startsOn: event.target.value })}
          />
        </label>
        <label>
          {t('weeks')}
          <input
            type="number"
            required
            min={1}
            max={52}
            value={draft.weeks}
            onChange={(event) => changeWeeks(event.target.value)}
          />
        </label>
      </div>

      {draft.sessions.map((session, index) => (
        <SessionEditor
          key={session.key}
          number={index + 1}
          session={session}
          weeks={draft.weeks}
          choices={choices}
          onChange={(changes) => changeSession(session.key, changes)}
          onCopy={() => change({ sessions: draft.sessions.toSpliced(index + 1, 0, copySession(session)) })}
          onRemove={() => change({ sessions: draft.sessions.toSpliced(index, 1) })}
        />
      ))}
      <button
        type="button"
        className="quiet"
        onClick={() => change({ sessions: [...draft.sessions, emptySession(draft.weeks)] })}
      >
        {t('addSession')}
      </button>

      {problems.length > 0 && (
        <div role="alert" className="error">
          <p>{t('problemsTitle')}</p>
          <ul>
            {problems.map((problem) => (
              <li key={JSON.stringify(problem)}>{t(`problems.${problem.code}`, { ...problem })}</li>
            ))}
          </ul>
        </div>
      )}
      <p>
        <button type="submit">{t('review')}</button>
      </p>
    </form>
  );
}
