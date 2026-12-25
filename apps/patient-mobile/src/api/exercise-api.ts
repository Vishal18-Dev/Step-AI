import type { ExerciseResult, PerformedSession, SubmitSession, Today, Upcoming } from '@step-ai/contracts';
import { keepUpcoming, withDayCopy } from '@/offline/cache';
import { dayIn } from '@/ui/dates';
import { type ApiResult, resultOf, signedInClient } from './client';

/** One day's sessions. Today in the patient's timezone if no day is given. */
export async function fetchDay(patientId: string, timezone: string, day?: string): Promise<ApiResult<Today>> {
  const client = await signedInClient();
  const request = day
    ? client.GET('/api/v1/patients/{patientId}/days/{day}', { params: { path: { patientId, day } } })
    : client.GET('/api/v1/patients/{patientId}/today', { params: { path: { patientId } } });
  return withDayCopy(patientId, day ?? dayIn(timezone), resultOf(request));
}

/** Reads the coming days and keeps them on the phone, for when there is no connection. */
export async function fetchUpcoming(patientId: string): Promise<ApiResult<Upcoming>> {
  const client = await signedInClient();
  const result = await resultOf(
    client.GET('/api/v1/patients/{patientId}/upcoming', { params: { path: { patientId } } }),
  );
  if ('data' in result) await keepUpcoming(patientId, result.data);
  return result;
}

// Every change carries an id made on the phone, so sending it again after a lost reply is harmless.

export interface StartSession {
  id: string;
  prescribedSessionId: string;
  scheduledOn: string;
  occurrence: number;
  startedAt: string;
}

export async function startSession(
  patientId: string,
  body: StartSession,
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
