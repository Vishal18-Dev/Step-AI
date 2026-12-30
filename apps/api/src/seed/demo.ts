import { randomBytes } from 'node:crypto';
import { loadEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { addDemoProgress, addDemoSupport, createDemoData } from './demo-data.js';
import { DEMO_PATIENTS, DEMO_STAFF } from './demo-people.js';

const env = loadEnv();
// A clinic with real patients never has this setting on, so this can never reach its database.
if (!env.ALLOW_PLACEHOLDER_CONTENT) {
  throw new Error('Demo data needs ALLOW_PLACEHOLDER_CONTENT=true, which is only for demonstrations');
}

const prisma = new PrismaService(env);
try {
  const isDemo = (await prisma.user.count({ where: { email: DEMO_STAFF.lead.email } })) > 0;
  if (isDemo) {
    await addDemoSupport(prisma);
    console.log(`Brought the demo up to date: ${await addDemoProgress(prisma)} sessions added.`);
  } else if ((await prisma.user.count()) > 0) {
    throw new Error('The database already has other users. Demo data needs an empty one.');
  } else {
    // Printed once and stored nowhere, so there is no shared default.
    const password = randomBytes(12).toString('base64url');
    await createDemoData(prisma, password);
    console.log(`Created the demo accounts, all with the password: ${password}`);
    for (const { email } of [...Object.values(DEMO_STAFF), ...DEMO_PATIENTS]) console.log(`  ${email}`);
  }
} finally {
  await prisma.$disconnect();
}
