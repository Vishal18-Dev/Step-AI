import { z } from 'zod';

/**
 * Wording that patients rely on for privacy and safety. Nobody on the development team may write it.
 *
 * To replace the placeholders, put in the text that the clinical lead and the privacy reviewer have
 * approved, give the privacy notice a new version, and set `isPlaceholder` to false. Until then the
 * API starts only where ALLOW_PLACEHOLDER_CONTENT is on.
 */
export const WORDING = {
  isPlaceholder: true as boolean,
  privacy: {
    /** Stored with each patient's acceptance. A new version asks every patient again. */
    version: 'placeholder-1',
    text: 'Placeholder. A privacy reviewer will supply this notice.',
  },
  discomfort: {
    message: 'Placeholder. The clinical lead will supply what to do if you feel discomfort.',
    options: [
      { id: 'placeholder-1', label: 'Placeholder option 1' },
      { id: 'placeholder-2', label: 'Placeholder option 2' },
    ],
  },
};

export const wordingSchema = z
  .object({
    isPlaceholder: z.boolean(),
    privacy: z.object({ version: z.string(), text: z.string() }),
    discomfort: z.object({
      message: z.string(),
      options: z.array(z.object({ id: z.string(), label: z.string() })),
    }),
  })
  .meta({ id: 'Wording' });

export function assertWordingAllowed(allowPlaceholders: boolean): void {
  if (WORDING.isPlaceholder && !allowPlaceholders) {
    throw new Error(
      'The privacy and safety wording is still a placeholder. See src/wording/wording.ts before a real release.',
    );
  }
}
