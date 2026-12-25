import { createApiClient } from '@step-ai/contracts';

/** For changes made from the browser. Requests go to this site, which forwards them to the API. */
export const browserApi = createApiClient({ baseUrl: '' });
