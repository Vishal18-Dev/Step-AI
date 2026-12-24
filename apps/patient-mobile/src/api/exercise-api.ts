import type { ExerciseResult, PerformedSession, Today } from '@step-ai/contracts';
import { tokenStore } from '@/session/token-store';
import { apiClient, type ApiResult, resultOf } from './client';

async function signedInClient() {
  return apiClient((await tokenStore.read()) ?? undefined);
}

export async function fetchToday(patientId: string): Promise<ApiResult<Today>> {
  const client = await signedInClient();
  return resultOf(client.GET('/api/v1/patients/{patientId}/today', { params: { path: { patientId } } }));
}

// Every change carries an id made on the phone, so sending it again after a lost reply is harmless.

export async function startSession(
  patientId: string,
  body: { id: string; prescribedSessionId: string; scheduledOn: string; startedAt: string },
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
  submittedAt: string,
): Promise<ApiResult<PerformedSession>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/sessions/{sessionId}/submit', {
      params: { path: { patientId, sessionId } },
      body: { submittedAt },
    }),
  );
}
