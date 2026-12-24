'use client';

import type { ExerciseVersion } from '@step-ai/contracts';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm, Field, TextAreaField, textFrom } from '@/components/action-form';
import { browserApi } from '@/lib/browser-api';
import { ExerciseMediaView } from './exercise-media-view';
import { MEDIA_TYPES, uploadMedia } from './upload-media';

interface Props {
  exerciseId: string | null;
  current: ExerciseVersion | null;
}

/** Creates an exercise, or saves changes to its draft. Neither reaches patients until it is approved. */
export function ExerciseForm({ exerciseId, current }: Props) {
  const t = useTranslations('exerciseForm');
  const common = useTranslations('common');
  const router = useRouter();
  const [media, setMedia] = useState<{ id: string; kind: 'image' | 'video'; url: string } | null>(
    current?.media ?? null,
  );
  const [upload, setUpload] = useState<'idle' | 'working' | 'failed' | 'notAccepted'>('idle');

  async function choose(file: File | undefined) {
    if (!file) return;
    setUpload('working');
    const result = await uploadMedia(file);
    if (typeof result === 'string') {
      setUpload(result);
    } else {
      setMedia(result);
      setUpload('idle');
    }
  }

  async function save(form: FormData): Promise<string | null> {
    if (upload === 'working') return t('uploadFirst');
    const body = {
      name: textFrom(form, 'name'),
      instructions: textFrom(form, 'instructions'),
      precautions: textFrom(form, 'precautions').trim() || null,
      mediaId: media?.id ?? null,
      mediaDescription: media ? textFrom(form, 'mediaDescription') : null,
    };
    const { data } = exerciseId
      ? await browserApi.PUT('/api/v1/exercises/{exerciseId}/draft', {
          params: { path: { exerciseId } },
          body,
        })
      : await browserApi.POST('/api/v1/exercises', { body });
    if (!data) return common('failed');
    router.push(`/exercises/${data.id}`);
    router.refresh();
    return null;
  }

  return (
    <ActionForm submitLabel={t('submit')} action={save}>
      <Field label={t('name')} name="name" maxLength={120} defaultValue={current?.name} />
      <TextAreaField
        label={t('instructions')}
        name="instructions"
        maxLength={4000}
        rows={8}
        defaultValue={current?.instructions}
      />
      <TextAreaField
        label={t('precautions')}
        help={t('precautionsHelp')}
        name="precautions"
        maxLength={2000}
        rows={4}
        required={false}
        defaultValue={current?.precautions ?? undefined}
      />
      <fieldset>
        <legend>{t('media')}</legend>
        {media && (
          <>
            <ExerciseMediaView media={{ ...media, description: t('mediaPreview') }} />
            <Field
              label={t('mediaDescription')}
              help={t('mediaDescriptionHelp')}
              name="mediaDescription"
              maxLength={500}
              defaultValue={current?.media?.description}
            />
          </>
        )}
        <label>
          {media ? t('mediaReplace') : t('mediaAdd')}
          <span className="help">{t('mediaHelp')}</span>
          <input
            type="file"
            accept={MEDIA_TYPES.join(',')}
            disabled={upload === 'working'}
            onChange={(event) => void choose(event.target.files?.[0])}
          />
        </label>
        <p role="status">{upload === 'working' && t('uploading')}</p>
        {(upload === 'failed' || upload === 'notAccepted') && (
          <p role="alert" className="error">
            {t(upload === 'failed' ? 'uploadFailed' : 'uploadNotAccepted')}
          </p>
        )}
        {media && (
          <button type="button" className="quiet" onClick={() => setMedia(null)}>
            {t('mediaRemove')}
          </button>
        )}
      </fieldset>
    </ActionForm>
  );
}
