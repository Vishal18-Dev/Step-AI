import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MediaStorage } from '../src/media/media-storage.js';
import { SYNTHETIC } from '../src/seed/synthetic-data.js';
import { type Harness, startHarness } from './support/harness.js';

let h: Harness;
/** Clinician A may approve exercises. Clinician B may only write them. */
let approver: string;
let writer: string;
let patient: string;

beforeAll(async () => {
  h = await startHarness();
  await h.app.get(MediaStorage).createBucketIfMissing();
  approver = await h.signInWithTwoFactor(SYNTHETIC.clinicianA.email);
  writer = await h.signInWithTwoFactor(SYNTHETIC.clinicianB.email);
  patient = await h.signIn(SYNTHETIC.patientA.email);
});
afterAll(() => h?.stop());

const content = (overrides: object = {}) => ({
  name: 'Test exercise',
  instructions: 'Test instructions',
  precautions: null,
  mediaId: null,
  mediaDescription: null,
  ...overrides,
});
const put = (path: string, body: object, token: string) =>
  h.http().put(`/api/v1${path}`).auth(token, { type: 'bearer' }).send(body);

async function create(overrides: object = {}) {
  const { body } = await h.post('/exercises', content(overrides), writer).expect(200);
  return body as { id: string; draft: { id: string; revision: number } };
}
async function approve(id: string) {
  const { body } = await h.post(`/exercises/${id}/draft/submit`, {}, writer).expect(200);
  const { id: versionId, revision } = body.draft;
  return h.post(`/exercises/${id}/draft/approve`, { versionId, revision }, approver);
}
const prescribable = async () => {
  const { body } = await h.get('/exercises/prescribable', writer).expect(200);
  return body.items as { exerciseId: string; versionId: string; name: string }[];
};
const offered = async (id: string) => (await prescribable()).find((item) => item.exerciseId === id);

describe('approval', () => {
  it('is needed before an exercise can be prescribed', async () => {
    const { id } = await create();
    expect(await offered(id)).toBeUndefined();
    await h.post(`/exercises/${id}/draft/submit`, {}, writer).expect(200);
    expect(await offered(id)).toBeUndefined();
    const { body } = await approve(id);
    expect(body).toMatchObject({
      draft: null,
      approved: { status: 'approved', writtenBy: 'Test Clinician B', approvedBy: 'Test Clinician A' },
    });
    expect(await offered(id)).toBeDefined();
  });

  it('is refused to a clinician without the permission, and to a draft not sent for review', async () => {
    const { id, draft } = await create();
    const body = { versionId: draft.id, revision: draft.revision };
    await h.post(`/exercises/${id}/draft/approve`, body, approver).expect(409);
    await h.post(`/exercises/${id}/draft/submit`, {}, writer).expect(200);
    await h.post(`/exercises/${id}/draft/approve`, body, writer).expect(403);
    await put(`/exercises/${id}/retirement`, { retired: true }, writer).expect(403);
  });

  it('never lands on wording that changed after the approver opened it', async () => {
    const { id, draft } = await create();
    await h.post(`/exercises/${id}/draft/submit`, {}, writer).expect(200);
    const { body: edited } = await put(
      `/exercises/${id}/draft`,
      content({ instructions: 'Changed' }),
      writer,
    ).expect(200);
    expect(edited.draft.status).toBe('draft');
    await h.post(`/exercises/${id}/draft/submit`, {}, writer).expect(200);
    const { body } = await h
      .post(`/exercises/${id}/draft/approve`, { versionId: draft.id, revision: draft.revision }, approver)
      .expect(409);
    expect(body.error.code).toBe('DRAFT_CHANGED');
  });
});

describe('changing an approved exercise', () => {
  it('starts a draft and leaves the approved wording in use until the change is approved', async () => {
    const { id } = await create();
    await approve(id);
    const before = await offered(id);

    const { body } = await put(`/exercises/${id}/draft`, content({ name: 'New name' }), writer).expect(200);
    expect(body.approved.name).toBe('Test exercise');
    expect(body.draft).toMatchObject({ name: 'New name', versionNumber: 2, status: 'draft' });
    expect(await offered(id)).toEqual(before);

    await approve(id);
    expect(await offered(id)).toMatchObject({ name: 'New name' });
    const old = await h.prisma.exerciseVersion.findUniqueOrThrow({ where: { id: before?.versionId ?? '' } });
    expect(old.name).toBe('Test exercise');
  });

  it('stops programs from using the older version', async () => {
    const { id } = await create();
    await approve(id);
    const old = await offered(id);
    await put(`/exercises/${id}/draft`, content({ name: 'Newer' }), writer).expect(200);
    await approve(id);
    const { body, status } = await publishWith(old?.versionId ?? '');
    expect(status).toBe(409);
    expect(body.error.code).toBe('EXERCISE_NOT_APPROVED');
  });

  it('can be undone by discarding the draft', async () => {
    const { id } = await create();
    await approve(id);
    await put(`/exercises/${id}/draft`, content({ name: 'Mistake' }), writer).expect(200);
    await h.post(`/exercises/${id}/draft/discard`, {}, writer).expect(200);
    const { body } = await h.get(`/exercises/${id}`, writer).expect(200);
    expect(body).toMatchObject({ draft: null, approved: { name: 'Test exercise' } });
    await h.post(`/exercises/${id}/draft/discard`, {}, writer).expect(409);
  });

  it('keeps one draft when two clinicians save at once', async () => {
    const { id } = await create();
    await approve(id);
    const replies = await Promise.all(
      ['One', 'Two', 'Three'].map((name) => put(`/exercises/${id}/draft`, content({ name }), writer)),
    );
    expect(replies.map((reply) => reply.status)).toEqual([200, 200, 200]);
    expect(await h.prisma.exerciseVersion.count({ where: { exerciseId: id } })).toBe(2);
  });
});

async function publishWith(exerciseVersionId: string) {
  const current = await h.get(`/patients/${h.people.patientB.id}/program`, writer);
  const noDosage = { sets: null, durationSeconds: null, restSeconds: null, intensity: null };
  return h.post(
    `/patients/${h.people.patientB.id}/program/versions`,
    {
      replacesVersionId: current.body.program?.versionId ?? null,
      name: 'Test program',
      startsOn: '2026-01-05',
      weeks: 1,
      sessions: [
        {
          name: 'Test session',
          kind: 'session',
          timesPerDay: 1,
          weekdays: [1],
          fromWeek: 1,
          toWeek: 1,
          exercises: [{ exerciseVersionId, ...noDosage, repetitions: 1 }],
        },
      ],
    },
    writer,
  );
}

it('retiring hides an exercise from new programs but not from existing ones', async () => {
  const { id } = await create({ precautions: 'Test precaution' });
  await approve(id);
  const versionId = (await offered(id))?.versionId ?? '';
  expect((await publishWith(versionId)).status).toBe(200);

  await put(`/exercises/${id}/retirement`, { retired: true }, approver).expect(200);
  expect(await offered(id)).toBeUndefined();
  expect((await publishWith(versionId)).status).toBe(409);
  const { body } = await h.get(`/patients/${h.people.patientB.id}/program`, writer).expect(200);
  expect(body.program.sessions[0].exercises[0]).toMatchObject({
    name: 'Test exercise',
    precautions: 'Test precaution',
  });

  await put(`/exercises/${id}/retirement`, { retired: false }, approver).expect(200);
  expect(await offered(id)).toBeDefined();
});

it('the library is closed to patients', async () => {
  await h.get('/exercises', patient).expect(403);
  await h.post('/exercises', content(), patient).expect(403);
  await h.post('/exercise-media', { contentType: 'image/png', sizeBytes: 10 }, patient).expect(403);
});

describe('photos and videos', () => {
  const png = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(100)]);
  const other = Buffer.concat([Buffer.from('<html>', 'latin1'), Buffer.alloc(png.length - 6)]);

  async function requestUpload(sizeBytes = png.length) {
    const { body } = await h
      .post('/exercise-media', { contentType: 'image/png', sizeBytes }, writer)
      .expect(200);
    const { id, upload } = body as { id: string; upload: { url: string; headers: Record<string, string> } };
    const send = async (file: Buffer, headers = upload.headers) =>
      (await fetch(upload.url, { method: 'PUT', headers, body: new Uint8Array(file) })).status;
    return { id, url: upload.url, send, check: () => h.post(`/exercise-media/${id}/check`, {}, writer) };
  }

  it('go to private storage and come back through a signed link', async () => {
    const media = await requestUpload();
    expect(await media.send(png)).toBe(200);
    await media.check().expect(200);
    const { draft } = (await create({ mediaId: media.id, mediaDescription: 'A test image' })) as unknown as {
      draft: { media: { url: string; kind: string; description: string } };
    };
    expect(draft.media).toMatchObject({ kind: 'image', description: 'A test image' });
    const signed = await fetch(draft.media.url);
    expect(signed.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await signed.arrayBuffer())).toEqual(png);

    const unsigned = await fetch(draft.media.url.split('?')[0] ?? '');
    expect(unsigned.status).toBe(403);
  });

  it('cannot be used before the file has arrived and been checked', async () => {
    const media = await requestUpload();
    await media.check().expect(409);
    const early = content({ mediaId: media.id, mediaDescription: 'x' });
    await h.post('/exercises', early, writer).expect(409);
  });

  it('are refused when the content is not the type it claims', async () => {
    const media = await requestUpload();
    expect(await media.send(other)).toBe(200);
    const { body } = await media.check().expect(409);
    expect(body.error.code).toBe('MEDIA_NOT_USABLE');
  });

  it('cannot be swapped after they are checked', async () => {
    const media = await requestUpload();
    expect(await media.send(png)).toBe(200);
    await media.check().expect(200);
    expect(await media.send(other)).toBe(412);
    const { 'If-None-Match': _, ...withoutGuard } = { 'If-None-Match': '', 'Content-Type': 'image/png' };
    expect(await media.send(other, withoutGuard)).toBe(403);
  });

  it('must have the size that was agreed, up to a limit', async () => {
    const media = await requestUpload(png.length + 1);
    expect(await media.send(png)).toBe(403);
    await h
      .post('/exercise-media', { contentType: 'image/png', sizeBytes: 11 * 1024 * 1024 }, writer)
      .expect(400);
    await h.post('/exercise-media', { contentType: 'text/html', sizeBytes: 10 }, writer).expect(400);
  });

  it('need a description', async () => {
    const media = await requestUpload();
    await media.send(png);
    await media.check().expect(200);
    await h.post('/exercises', content({ mediaId: media.id }), writer).expect(400);
  });
});
