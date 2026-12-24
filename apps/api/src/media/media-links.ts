import type { ExerciseMediaView } from '../exercises/exercise.schemas.js';
import type { ExerciseMedia } from '../generated/prisma/client.js';
import type { MediaStorage } from './media-storage.js';
import { MEDIA_TYPES, type MediaType } from './media-types.js';

/** An exercise's photo or video with a fresh link, or null if it has none. */
export async function mediaView(
  storage: MediaStorage,
  version: { media: ExerciseMedia | null; mediaDescription: string | null },
): Promise<ExerciseMediaView | null> {
  const { media, mediaDescription } = version;
  if (!media) return null;
  return {
    id: media.id,
    kind: MEDIA_TYPES[media.contentType as MediaType].kind,
    url: await storage.viewLink(media.id),
    description: mediaDescription ?? '',
  };
}
