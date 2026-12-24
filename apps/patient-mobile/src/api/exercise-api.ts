import type { ExerciseResult, PerformedSession, SubmitSession, Today } from '@step-ai/contracts';
import { type ApiResult, resultOf, signedInClient } from './client';

/** One day's sessions. Today if no day is given. */
export async function fetchDay(patientId: string, day?: string): Promise<ApiResult<Today>> {
  const client = await signedInClient();
  if (day) {
    return resultOf(
      client.GET('/api/v1/patients/{patientId}/days/{day}', { params: { path: { patientId, day } } }),
    );
  }
  return resultOf(client.GET('/api/v1/patients/{patientId}/today', { params: { path: { patientId } } }));
}

// Every change carries an id made on the phone, so sending it again after a lost reply is harmless.

export async function startSession(
  patientId: string,
  body: {
    id: string;
    prescribedSessionId: string;
    scheduledOn: string;
    occurrence: number;
    startedAt: string;
  },
): Promise<ApiResult<PerformedSession>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/sessions', { params: { path: { patientId } }, body }),
  );
}

export async function recordExercise(
  patientId: string,
  sessionId: string,
  body: { id: string; prescribedExerciseId: string; result: ExerciseResult; recordedAt: string },
): Promise<ApiResult<PerformedSession>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/sessions/{sessionId}/records', {
      params: { path: { patientId, sessionId } },
      body,
    }),
  );
}

export async function submitSession(
  patientId: string,
  sessionId: string,
  body: SubmitSession,
): Promise<ApiResult<PerformedSession>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/sessions/{sessionId}/submit', {
      params: { path: { patientId, sessionId } },
      body,
    }),
  );
}
