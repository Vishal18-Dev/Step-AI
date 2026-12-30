import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { createAuthMiddleware } from 'better-auth/api';
import { bearer, twoFactor } from 'better-auth/plugins';
import type { AuditService } from '../audit/audit.service.js';
import type { Env } from '../config/env.js';
import type { PrismaService } from '../database/prisma.service.js';

export const AUTH = Symbol('AUTH');
export const AUTH_BASE_PATH = '/api/v1/auth';

export function createAuth(env: Env, prisma: PrismaService, audit: AuditService) {
  return betterAuth({
    appName: 'Step AI',
    baseURL: env.WEB_ORIGIN,
    basePath: AUTH_BASE_PATH,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.WEB_ORIGIN, ...env.CORS_ORIGINS],
    telemetry: { enabled: false },
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    // Accounts come from an invitation or an administrator, never from open registration.
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    user: {
      additionalFields: {
        // `input: false` stops a caller from setting their own role.
        role: { type: 'string', required: true, input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: env.NODE_ENV !== 'test', storage: 'database' },
    advanced: {
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: [env.CLIENT_IP_HEADER] },
      useSecureCookies: env.NODE_ENV === 'production',
    },
    // The phone app sends its session as a bearer token; the website uses an HTTP-only cookie.
    plugins: [bearer({ requireSignature: true }), twoFactor({ issuer: 'Step AI' })],
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const userId = ctx.context.session?.user.id;
        if (ctx.path !== '/change-password' || !userId || ctx.context.returned instanceof Error) return;
        await audit.record({
          action: 'account.password_changed',
          actorUserId: userId,
          targetType: 'user',
          targetId: userId,
        });
      }),
    },
    databaseHooks: {
      session: {
        create: {
          after: async (session) => {
            await audit.record({ action: 'auth.session_created', actorUserId: session.userId });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
