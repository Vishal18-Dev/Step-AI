import { apiClient, type ApiResult, resultOf } from './client';

export function activateAccount(input: {
  code: string;
  email: string;
  password: string;
}): Promise<ApiResult<unknown>> {
  return resultOf(apiClient().POST('/api/v1/invitations/activate', { body: input }));
}

/** Uses a code from the clinic to choose a new password. */
export function resetPassword(input: { code: string; password: string }): Promise<ApiResult<unknown>> {
  return resultOf(apiClient().POST('/api/v1/password-resets/use', { body: input }));
}
