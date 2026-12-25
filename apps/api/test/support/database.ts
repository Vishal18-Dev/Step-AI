import { randomBytes } from 'node:crypto';
import { Client } from 'pg';

/** Any role that may create databases and roles. Tests only touch databases they create themselves. */
export const SERVER_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://stepai:stepai@localhost:5432/postgres';

/** As the owner of the tables, unless a role is given. The role's password is its name. */
export function databaseUrl(name: string, role?: string): string {
  const url = new URL(SERVER_URL);
  url.pathname = `/${name}`;
  if (role) [url.username, url.password] = [role, role];
  return url.toString();
}

export async function runOnServer(sql: string, connectionString = SERVER_URL): Promise<void> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

export function uniqueDatabaseName(): string {
  return `stepai_test_${randomBytes(6).toString('hex')}`;
}
