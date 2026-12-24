import { browserApi } from '@/lib/browser-api';

export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

const isMediaType = (type: string): type is MediaType => (MEDIA_TYPES as readonly string[]).includes(type);

/** Sends the file straight to storage, then asks the API to check what arrived. */
export async function uploadMedia(
  file: File,
): Promise<{ id: string; kind: 'image' | 'video'; url: string } | 'failed' | 'notAccepted'> {
  if (!isMediaType(file.type)) return 'notAccepted';
  try {
    const created = await browserApi.POST('/api/v1/exercise-media', {
      body: { contentType: file.type, sizeBytes: file.size },
    });
    if (created.response.status === 400) return 'notAccepted';
    if (!created.data) return 'failed';
    const { id, upload } = created.data;

    const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
    if (!sent.ok) return 'failed';

    const checked = await browserApi.POST('/api/v1/exercise-media/{mediaId}/check', {
      params: { path: { mediaId: id } },
    });
    if (checked.response.status === 409) return 'notAccepted';
    if (!checked.data) return 'failed';
    return { id, kind: file.type.startsWith('video/') ? 'video' : 'image', url: checked.data.url };
  } catch {
    return 'failed';
  }
}
