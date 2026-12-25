import { writeFile } from 'node:fs/promises';
import { createApp } from '../app.js';
import { buildOpenApiDocument } from './document.js';

// Writes the API description that the web and mobile clients are generated from.
// It never connects to a database, so the values below only satisfy validation.
const app = await createApp({
  NODE_ENV: 'test',
  PORT: 4000,
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://unused:unused@localhost:5432/unused',
  BETTER_AUTH_SECRET: 'only-used-to-export-the-api-description',
  WEB_ORIGIN: 'http://localhost:3000',
  CORS_ORIGINS: [],
  ALLOW_PLACEHOLDER_CONTENT: true,
  PRIVACY_CONTACT: '',
  MEDIA_ENDPOINT: 'http://localhost:7070',
  MEDIA_REGION: 'us-east-1',
  MEDIA_BUCKET: 'exercise-media',
  MEDIA_ACCESS_KEY: 'unused',
  MEDIA_SECRET_KEY: 'unused',
  CLIENT_IP_HEADER: 'x-forwarded-for',
});
const target = new URL('../../../../packages/contracts/openapi.json', import.meta.url);
await writeFile(target, `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`);
await app.close();
