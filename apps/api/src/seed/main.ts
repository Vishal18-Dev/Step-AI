import { randomBytes } from 'node:crypto';
import { loadEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { MediaStorage } from '../media/media-storage.js';
import { createSyntheticData, SYNTHETIC } from './synthetic-data.js';

const env = loadEnv();
if (env.NODE_ENV === 'production') throw new Error('Synthetic data must not be added in production');

const prisma = new PrismaService(env);
try {
  if ((await prisma.user.count()) > 0) {
    throw new Error(
      'The database already has users. Reset it first with: pnpm --filter @step-ai/api exec prisma migrate reset',
    );
  }
  // A new password every time, so there is no shared default to leak into a real environment.
  const password = randomBytes(12).toString('base64url');
  await new MediaStorage(env).createBucketIfMissing();
  await createSyntheticData(prisma, password);
  console.log(`Created synthetic accounts, all with the password: ${password}`);
  for (const { email } of Object.values(SYNTHETIC)) console.log(`  ${email}`);
} finally {
  await prisma.$disconnect();
}
