const MB = 1024 * 1024;

const startsWith = (bytes: Uint8Array, text: string, offset = 0) =>
  Buffer.from(bytes.subarray(offset, offset + text.length)).toString('latin1') === text;

/** Formats that phones and browsers can all play or show, with a check of how each file begins. */
export const MEDIA_TYPES = {
  'image/jpeg': { kind: 'image', maxBytes: 10 * MB, matches: (b) => startsWith(b, '\xff\xd8\xff') },
  'image/png': { kind: 'image', maxBytes: 10 * MB, matches: (b) => startsWith(b, '\x89PNG') },
  'image/webp': {
    kind: 'image',
    maxBytes: 10 * MB,
    matches: (b) => startsWith(b, 'RIFF') && startsWith(b, 'WEBP', 8),
  },
  'video/mp4': { kind: 'video', maxBytes: 200 * MB, matches: (b) => startsWith(b, 'ftyp', 4) },
} as const satisfies Record<
  string,
  { kind: 'image' | 'video'; maxBytes: number; matches: (firstBytes: Uint8Array) => boolean }
>;

export type MediaType = keyof typeof MEDIA_TYPES;
export const mediaTypeNames = Object.keys(MEDIA_TYPES) as [MediaType, ...MediaType[]];
