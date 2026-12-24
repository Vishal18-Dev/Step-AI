import { getRequestConfig } from 'next-intl/server';

// English is the only language for now. A second one needs a message file and a way to choose it.
export default getRequestConfig(async () => ({
  locale: 'en',
  messages: (await import('../../messages/en.json')).default,
}));
