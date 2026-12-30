import type {
  Inbox,
  NewPatientQuestion,
  NewStrengthCheck,
  PatientQuestion,
  StrengthChecks,
  UnderstoodQuestion,
} from '@step-ai/contracts';
import { withCopy } from '@/offline/cache';
import { type ApiResult, resultOf, signedInClient } from './client';

const ofPatient = (patientId: string) => ({ params: { path: { patientId } } });

/** Finds what a question is about. It needs a connection, and stores nothing. */
export async function understandQuestion(
  patientId: string,
  text: string,
): Promise<ApiResult<UnderstoodQuestion>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/questions/understand', {
      ...ofPatient(patientId),
      body: { text },
    }),
  );
}

export async function sendQuestion(
  patientId: string,
  body: NewPatientQuestion,
): Promise<ApiResult<PatientQuestion>> {
  const client = await signedInClient();
  return resultOf(client.POST('/api/v1/patients/{patientId}/questions', { ...ofPatient(patientId), body }));
}

export async function fetchQuestions(patientId: string): Promise<ApiResult<{ items: PatientQuestion[] }>> {
  const client = await signedInClient();
  return withCopy(
    `${patientId}:questions`,
    resultOf(client.GET('/api/v1/patients/{patientId}/questions', ofPatient(patientId))),
  );
}

export async function fetchInbox(patientId: string): Promise<ApiResult<Inbox>> {
  const client = await signedInClient();
  return resultOf(client.GET('/api/v1/patients/{patientId}/inbox', ofPatient(patientId)));
}

export async function markSeen(patientId: string, what: 'check_in' | 'replies'): Promise<ApiResult<Inbox>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/inbox/seen', { ...ofPatient(patientId), body: { what } }),
  );
}

export async function fetchStrengthChecks(patientId: string): Promise<ApiResult<StrengthChecks>> {
  const client = await signedInClient();
  return withCopy(
    `${patientId}:strength`,
    resultOf(client.GET('/api/v1/patients/{patientId}/strength-checks', ofPatient(patientId))),
  );
}

export async function sendStrengthCheck(
  patientId: string,
  body: NewStrengthCheck,
): Promise<ApiResult<StrengthChecks>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/strength-checks', { ...ofPatient(patientId), body }),
  );
}
