import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1).max(max);

export const exerciseContentSchema = z
  .object({
    name: text(120),
    instructions: text(4000),
    precautions: text(2000).nullable(),
    mediaId: z.uuid().nullable(),
    mediaDescription: text(500).nullable().meta({
      description: 'What the photo or video shows. Needed whenever there is one.',
    }),
  })
  .refine((content) => (content.mediaId === null) === (content.mediaDescription === null), {
    message: 'and a photo or video belong together',
    path: ['mediaDescription'],
  })
  .meta({ id: 'ExerciseContent' });

export const exerciseMediaSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(['image', 'video']),
    url: z.url().meta({ description: 'Stops working after an hour' }),
    description: z.string(),
  })
  .meta({ id: 'ExerciseMedia' });

export const exerciseVersionSchema = z
  .object({
    id: z.uuid(),
    versionNumber: z.number().int(),
    revision: z.number().int().meta({ description: 'Goes up with every edit. Send it when approving.' }),
    status: z.enum(['draft', 'in_review', 'approved']),
    name: z.string(),
    instructions: z.string(),
    precautions: z.string().nullable(),
    media: exerciseMediaSchema.nullable(),
    isPlaceholder: z.boolean(),
    writtenBy: z.string().nullable(),
    approvedBy: z.string().nullable(),
    approvedAt: z.iso.datetime().nullable(),
  })
  .meta({ id: 'ExerciseVersion' });

export const exerciseSchema = z
  .object({
    id: z.uuid(),
    retired: z.boolean(),
    approved: exerciseVersionSchema.nullable().meta({ description: 'The newest approved version' }),
    draft: exerciseVersionSchema.nullable().meta({ description: 'Changes that are not approved yet' }),
  })
  .meta({ id: 'Exercise' });

export const exerciseLibrarySchema = z
  .object({ items: z.array(exerciseSchema) })
  .meta({ id: 'ExerciseLibrary' });

export const exerciseChoicesSchema = z
  .object({
    items: z.array(
      z
        .object({
          versionId: z.uuid(),
          exerciseId: z.uuid(),
          name: z.string(),
          isPlaceholder: z.boolean(),
        })
        .meta({ id: 'ExerciseChoice' }),
    ),
  })
  .meta({ id: 'ExerciseChoices' });

export const approvalSchema = z
  .object({ versionId: z.uuid(), revision: z.number().int() })
  .meta({ id: 'ExerciseApproval' });

export type ExerciseMediaView = z.infer<typeof exerciseMediaSchema>;
export type ExerciseContent = z.infer<typeof exerciseContentSchema>;
export type ExerciseVersionView = z.infer<typeof exerciseVersionSchema>;
export type ExerciseView = z.infer<typeof exerciseSchema>;
export type ExerciseChoices = z.infer<typeof exerciseChoicesSchema>;
export type ExerciseApproval = z.infer<typeof approvalSchema>;
