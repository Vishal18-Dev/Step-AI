import { renderRouter } from 'expo-router/testing-library';
import { dayIn } from '@/ui/dates';

export const KEY = 'step-ai.session';
export const patient = {
  name: 'Test Patient A',
  role: 'patient',
  patientId: '4b4a5f3e-6f3f-4a55-9d2b-0d3a3f1c2b11',
  clinicianId: null,
  canApproveExercises: false,
  twoFactorSetupRequired: false,
};

export const base = `/patients/${patient.patientId}`;
export const wording = {
  isReviewed: false,
  privacy: { version: 'v1', sections: [{ heading: 'About', text: 'Placeholder privacy notice' }] },
  discomfort: {
    emergencyNumber: '000',
    guidance: [{ heading: 'Help', text: 'Placeholder safety message' }],
    options: [{ id: 'o1', label: 'Placeholder option' }],
  },
};
export const onboarding = {
  privacyAccepted: true,
  displayName: 'Test Patient A',
  timezone: 'Asia/Kolkata',
  clinicians: ['Test Clinician A'],
};
export const emptyProgress = { today: '2026-01-05', days: [] };
/** What the app asks for whenever a patient is signed in. */
export const signedInReplies = {
  '/me': { status: 200, body: patient },
  '/wording': { status: 200, body: wording },
  [`${base}/onboarding`]: { status: 200, body: onboarding },
  [`${base}/progress`]: { status: 200, body: emptyProgress },
  [`${base}/program`]: { status: 200, body: { program: null } },
  [`${base}/upcoming`]: { status: 200, body: { days: [] } },
  [`${base}/inbox`]: { status: 200, body: { checkIn: null, newReplies: 0 } },
  [`${base}/strength-checks`]: { status: 200, body: { isOn: false, items: [] } },
};

export type Reply = { status: number; body?: object; token?: string } | 'offline';
export interface Call {
  path: string;
  body: Record<string, string>;
}

/** Answers requests by path. Anything unexpected fails the test. */
export function serve(replies: Record<string, Reply | ((body: Record<string, string>) => Reply)>) {
  const calls: Call[] = [];
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(request.url).pathname.replace('/api/v1', '');
    const text = request.method === 'GET' ? '' : await request.text();
    const body = text ? JSON.parse(text) : {};
    calls.push({ path, body });
    const found = replies[path];
    if (!found) throw new Error(`Unexpected request to ${path}`);
    const reply = typeof found === 'function' ? found(body) : found;
    if (reply === 'offline') throw new TypeError('Network request failed');
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: {
        'Content-Type': 'application/json',
        ...(reply.token ? { 'set-auth-token': reply.token } : {}),
      },
    });
  }) as typeof fetch;
  return calls;
}

export const exercise = (id: string, name: string, dosage: object = {}) => ({
  id,
  exerciseId: id,
  exerciseVersionId: id,
  name,
  instructions: 'Placeholder instructions',
  precautions: 'Placeholder precautions',
  isPlaceholder: true,
  sets: null,
  repetitions: 1,
  durationSeconds: null,
  restSeconds: null,
  intensity: null,
  media: null,
  ...dosage,
});
export const prescribed = {
  id: 'planned-1',
  name: 'Test session',
  kind: 'session',
  timesPerDay: 1,
  weekdays: [1],
  fromWeek: 1,
  toWeek: 1,
  exercises: [exercise('e1', 'Placeholder one'), exercise('e2', 'Placeholder two')],
};

/** The phone looks for its copy of today by its own clock, so the stand-in must agree with it. */
export const serverDay = dayIn('Asia/Kolkata');

/** A small stand-in for the API that remembers one session, like the real one does. */
export function serveSession(planned = prescribed) {
  const results: Record<string, string> = {};
  let sessionId: string | null = null;
  let submittedAt: string | null = null;
  let connection: 'online' | 'offline' | 'replyLost' = 'online';
  const performed = () => ({
    id: sessionId,
    prescribedSessionId: prescribed.id,
    name: planned.name,
    kind: 'session',
    occurrence: 1,
    difficulty: null,
    comment: null,
    programVersionNumber: 1,
    scheduledOn: serverDay,
    status: submittedAt ? 'partially_completed' : 'in_progress',
    startedAt: '2026-01-05T05:00:00Z',
    submittedAt,
    exercises: planned.exercises.map(({ id, name }) => ({
      prescribedExerciseId: id,
      name,
      result: results[id] ?? null,
    })),
  });
  const today = () => ({
    date: serverDay,
    program: {
      name: 'Test program',
      week: 1,
      weeks: 1,
      versionNumber: 1,
      publishedAt: '2026-01-01T05:00:00Z',
    },
    sessions: [{ prescribed: planned, occurrence: 1, performed: sessionId ? performed() : null }],
  });
  const saved =
    (save: (body: Record<string, string>) => void) =>
    (body: Record<string, string>): Reply => {
      if (connection === 'offline') return 'offline';
      save(body);
      return connection === 'replyLost' ? 'offline' : { status: 200, body: performed() };
    };
  // The session id is chosen by the app, so its paths are only known once it starts.
  const replies: Parameters<typeof serve>[0] = {
    ...signedInReplies,
    [`${base}/today`]: () => (connection === 'offline' ? 'offline' : { status: 200, body: today() }),
    [`${base}/upcoming`]: () =>
      connection === 'offline' ? 'offline' : { status: 200, body: { days: [today()] } },
    [`${base}/discomfort-reports`]: saved(() => undefined),
    [`${base}/sessions`]: saved((body) => {
      sessionId = body.id ?? null;
      replies[`${base}/sessions/${sessionId}/records`] = saved((record) => {
        results[record.prescribedExerciseId ?? ''] = record.result ?? '';
      });
      replies[`${base}/sessions/${sessionId}/submit`] = saved((submit) => {
        submittedAt = submit.submittedAt ?? null;
      });
    }),
  };
  return {
    calls: serve(replies),
    replies,
    setConnection: (value: typeof connection) => void (connection = value),
  };
}

export async function openApp() {
  await renderRouter('./src/app');
}

/** Stands in for the phone's keychain. */
export function fakeSecureStore() {
  const values = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void values.set(key, value),
    deleteItemAsync: async (key: string) => void values.delete(key),
  };
}
