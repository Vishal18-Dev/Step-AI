import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { toNodeHandler } from 'better-auth/node';
import { json } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { AUTH, AUTH_BASE_PATH, type Auth } from './auth/auth.js';
import type { Env } from './config/env.js';
import { assertWordingAllowed } from './wording/wording.js';

/** Builds the application exactly as it runs in production. Tests use this too. */
export async function createApp(env: Env): Promise<NestExpressApplication> {
  assertWordingAllowed(env.ALLOW_PLACEHOLDER_CONTENT, env.PRIVACY_CONTACT);
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), {
    bodyParser: false,
    bufferLogs: true,
    abortOnError: false,
  });
  app.useLogger(app.get(Logger));
  app.use(helmet());
  if (env.CORS_ORIGINS.length > 0) {
    app.enableCors({ origin: env.CORS_ORIGINS, exposedHeaders: ['set-auth-token'] });
  }
  // Better Auth reads the raw request, so its routes come before the JSON parser.
  app.use(AUTH_BASE_PATH, toNodeHandler(app.get<Auth>(AUTH)));
  app.use(json({ limit: '100kb' }));
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  return app;
}
