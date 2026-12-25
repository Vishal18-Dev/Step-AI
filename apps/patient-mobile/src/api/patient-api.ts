import type { NewDiscomfortReport, Onboarding, Program, Progress, Wording } from '@step-ai/contracts';
import { withCopy } from '@/offline/cache';
import { type ApiResult, resultOf, signedInClient } from './client';

const ofPatient = (patientId: string) => ({ params: { path: { patientId } } });

export async function fetchWording(): Promise<ApiResult<Wording>> {
  const client = await signedInClient();
  return withCopy('wording', resultOf(client.GET('/api/v1/wording')));
}

export async function fetchOnboarding(patientId: string): Promise<ApiResult<Onboarding>> {
  const client = await signedInClient();
  return withCopy(
    `${patientId}:onboarding`,
    resultOf(client.GET('/api/v1/patients/{patientId}/onboarding', ofPatient(patientId))),
  );
}

export async function acceptPrivacy(patientId: string, version: string): Promise<ApiResult<Onboarding>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/onboarding/privacy', {
      ...ofPatient(patientId),
      body: { version, acceptedAt: new Date().toISOString() },
    }),
  );
}

export async function fetchProgram(patientId: string): Promise<ApiResult<{ program: Program | null }>> {
  const client = await signedInClient();
  return withCopy(
    `${patientId}:program`,
    resultOf(client.GET('/api/v1/patients/{patientId}/program', ofPatient(patientId))),
  );
}

/** The Monday to Sunday week that contains a day. This week if no day is given. */
export async function fetchProgress(patientId: string, weekOf?: string): Promise<ApiResult<Progress>> {
  const client = await signedInClient();
  return withCopy(
    `${patientId}:progress:${weekOf ?? 'now'}`,
    resultOf(
      client.GET('/api/v1/patients/{patientId}/progress', {
        params: { path: { patientId }, query: weekOf ? { weekOf } : {} },
      }),
    ),
  );
}

export async function reportDiscomfort(
  patientId: string,
  body: NewDiscomfortReport,
): Promise<ApiResult<unknown>> {
  const client = await signedInClient();
  return resultOf(
    client.POST('/api/v1/patients/{patientId}/discomfort-reports', { ...ofPatient(patientId), body }),
  );
}
