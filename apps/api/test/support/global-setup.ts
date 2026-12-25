import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import type { TestProject } from 'vitest/node';
import { databaseUrl, runOnServer, uniqueDatabaseName } from './database.js';

declare module 'vitest' {
  interface ProvidedContext {
    templateDatabase: string;
    apiRole: string;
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
  // The API under test gets the same limited role as in production, so a missing permission fails here.
  const role = template;
  await runOnServer(`CREATE ROLE "${role}" LOGIN PASSWORD '${role}'`);
  // Lets the tests close its connections before dropping their databases.
  await runOnServer(`GRANT "${role}" TO CURRENT_USER`);
  const permissions = await readFile(new URL('../../prisma/runtime-role.sql', import.meta.url), 'utf8');
  await runOnServer(permissions.replaceAll(':"role"', `"${role}"`), databaseUrl(template));
  project.provide('templateDatabase', template);
  project.provide('apiRole', role);
  return async () => {
    await runOnServer(`DROP DATABASE IF EXISTS "${template}" WITH (FORCE)`);
    await runOnServer(`DROP ROLE "${role}"`);
  };
}
