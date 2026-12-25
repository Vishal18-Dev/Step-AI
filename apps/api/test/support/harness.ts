import type { NestExpressApplication } from '@nestjs/platform-express';
import { generateSync } from 'otplib';
import request from 'supertest';
import { inject } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Env } from '../../src/config/env.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { createSyntheticData } from '../../src/seed/synthetic-data.js';
import { databaseUrl, runOnServer, uniqueDatabaseName } from './database.js';

export const PASSWORD = 'synthetic-test-password';

export function testEnv(database: string): Env {
  return {
    NODE_ENV: 'test',
    PORT: 0,
    LOG_LEVEL: 'silent',
    DATABASE_URL: databaseUrl(database, inject('apiRole')),
    BETTER_AUTH_SECRET: 'test-only-secret-with-enough-characters',
    WEB_ORIGIN: 'http://localhost:3000',
    CORS_ORIGINS: [],
    ALLOW_PLACEHOLDER_CONTENT: true,
    PRIVACY_CONTACT: 'Test Contact, 00000 00000',
    MEDIA_ENDPOINT: process.env.TEST_MEDIA_ENDPOINT ?? 'http://localhost:7070',
    MEDIA_REGION: 'us-east-1',
    MEDIA_BUCKET: 'exercise-media-test',
    MEDIA_ACCESS_KEY: 'stepai-local',
    MEDIA_SECRET_KEY: 'stepai-local-secret',
    CLIENT_IP_HEADER: 'x-forwarded-for',
  };
}

export type Harness = Awaited<ReturnType<typeof startHarness>>;

/** The real application on its own real database, filled with synthetic people. */
export async function startHarness() {
  const database = uniqueDatabaseName();
  await runOnServer(`CREATE DATABASE "${database}" TEMPLATE "${inject('templateDatabase')}"`);
  const app: NestExpressApplication = await createApp(testEnv(database));
  await app.init();
  // For fixtures and for looking behind the API. The app itself cannot do everything that this can.
  const prisma = new PrismaService({ ...testEnv(database), DATABASE_URL: databaseUrl(database) });
  const people = await createSyntheticData(prisma, PASSWORD);
  const http = () => request(app.getHttpServer());

  const passwordSignIn = (email: string, password = PASSWORD) =>
    http().post('/api/v1/auth/sign-in/email').send({ email, password });

  /** Signs in and returns a bearer token. */
  const signIn = async (email: string): Promise<string> => {
    const response = await passwordSignIn(email).expect(200);
    return tokenFrom(response);
  };

  /** Signs in as staff and sets up an authenticator app, as a real clinician must. */
  const signInWithTwoFactor = async (email: string): Promise<string> => {
    const token = await signIn(email);
    const enable = await http()
      .post('/api/v1/auth/two-factor/enable')
      .auth(token, { type: 'bearer' })
      .send({ password: PASSWORD })
      .expect(200);
    const secret = new URL(enable.body.totpURI).searchParams.get('secret') ?? '';
    const verify = await http()
      .post('/api/v1/auth/two-factor/verify-totp')
      .auth(token, { type: 'bearer' })
      .send({ code: generateSync({ secret }) })
      .expect(200);
    return tokenFrom(verify);
  };

  const get = (path: string, token?: string) => {
    const call = http().get(`/api/v1${path}`);
    return token ? call.auth(token, { type: 'bearer' }) : call;
  };

  const post = (path: string, body: object, token?: string) => {
    const call = http().post(`/api/v1${path}`).send(body);
    return token ? call.auth(token, { type: 'bearer' }) : call;
  };

  const stop = async () => {
    await app.close();
    await prisma.$disconnect();
    await runOnServer(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  };

  return {
    app,
    database,
    prisma,
    people,
    http,
    get,
    post,
    passwordSignIn,
    signIn,
    signInWithTwoFactor,
    stop,
  };
}

function tokenFrom(response: request.Response): string {
  const token = response.headers['set-auth-token'];
  if (!token) throw new Error('No session token in the response');
  return token;
}
