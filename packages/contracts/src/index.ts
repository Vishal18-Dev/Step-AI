import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './schema';

/** A typed client for the Step AI API, generated from its OpenAPI description. */
export function createApiClient(options: ClientOptions) {
  return createClient<paths>(options);
}

export type ApiClient = ReturnType<typeof createApiClient>;
export type Me = components['schemas']['Me'];
export type Patient = components['schemas']['Patient'];
export type ErrorResponse = components['schemas']['ErrorResponse'];
