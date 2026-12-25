import { apiClient, type ApiResult, resultOf } from './client';

export function activateAccount(input: {
  code: string;
  email: string;
  password: string;
}): Promise<ApiResult<unknown>> {
  return resultOf(apiClient().POST('/api/v1/invitations/activate', { body: input }));
}
