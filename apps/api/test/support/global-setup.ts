import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';
import { databaseUrl, runOnServer, uniqueDatabaseName } from './database.js';

declare module 'vitest' {
  interface ProvidedContext {
    templateDatabase: string;
  }
}

/** Migrates one empty database, which each test file then copies. */
export default async function setup(project: TestProject) {
  const template = uniqueDatabaseName();
  await runOnServer(`CREATE DATABASE "${template}"`);
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: databaseUrl(template) },
    stdio: 'pipe',
  });
  project.provide('templateDatabase', template);
  return () => runOnServer(`DROP DATABASE IF EXISTS "${template}" WITH (FORCE)`);
}
