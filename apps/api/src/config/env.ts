import { z } from 'zod';

const originList = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  WEB_ORIGIN: z.url(),
  CORS_ORIGINS: originList,
  /** Placeholder exercises and wording have had no clinical review. Never turn this on for real patients. */
  ALLOW_PLACEHOLDER_CONTENT: z.stringbool().default(false),
  /** Who patients contact about their information. Private: never write a real one in the repository. */
  PRIVACY_CONTACT: z.string().trim().max(200).default(''),
  /** S3-compatible storage for exercise photos and videos. The bucket must be private. */
  MEDIA_ENDPOINT: z.url(),
  MEDIA_REGION: z.string().min(1).default('us-east-1'),
  MEDIA_BUCKET: z.string().min(1),
  MEDIA_ACCESS_KEY: z.string().min(1),
  MEDIA_SECRET_KEY: z.string().min(1),
  CLIENT_IP_HEADER: z.string().min(1).default('x-forwarded-for'),
});

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Names and reasons only: the values may be secrets.
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration\n${problems.join('\n')}`);
  }
  return result.data;
}
