import { randomBytes } from 'node:crypto';
import { Client } from 'pg';

/** Any role that may create databases. Tests only touch databases they create themselves. */
export const SERVER_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://stepai:stepai@localhost:5432/postgres';

export function databaseUrl(name: string): string {
  const url = new URL(SERVER_URL);
  url.pathname = `/${name}`;
  return url.toString();
}

export async function runOnServer(sql: string): Promise<void> {
  const client = new Client({ connectionString: SERVER_URL });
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
