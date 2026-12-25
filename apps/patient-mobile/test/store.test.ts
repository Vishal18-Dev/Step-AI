import type { Store } from '@/offline/memory-store';
import * as SQLite from 'expo-sqlite';

jest.unmock('@/offline/store');
jest.mock('expo-secure-store', () => {
  const values = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void values.set(key, value),
  };
});
jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: async (count: number) => new Uint8Array(count).fill(7),
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
  deleteDatabaseAsync: jest.fn(async () => {}),
}));

interface NodeSqlite {
  DatabaseSync: new (path: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      run: (...values: string[]) => unknown;
      get: (...values: string[]) => unknown;
    };
  };
}

/** The same SQL runs on a real SQLite. Only the encryption is pretended, because Node has none. */
function database(hasCipher: boolean) {
  const { DatabaseSync } = jest.requireActual<NodeSqlite>('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const statements: string[] = [];
  jest.mocked(SQLite.openDatabaseAsync).mockResolvedValue({
    execAsync: async (sql: string) => {
      statements.push(sql);
      db.exec(sql);
    },
    runAsync: async (sql: string, ...values: string[]) => db.prepare(sql).run(...values),
    getFirstAsync: async (sql: string, ...values: string[]) =>
      sql === 'PRAGMA cipher_version'
        ? hasCipher
          ? { cipher_version: '4' }
          : null
        : (db.prepare(sql).get(...values) ?? null),
    closeAsync: async () => undefined,
  } as unknown as SQLite.SQLiteDatabase);
  return statements;
}

function freshStore(): Store {
  let store: Store | undefined;
  jest.isolateModules(() => {
    store = jest.requireActual<{ store: Store }>('@/offline/store').store;
  });
  return store!;
}

it('encrypts with a key from the keychain before storing anything', async () => {
  const statements = database(true);
  const store = freshStore();
  await store.write('a:1', 'one');
  await store.write('a:1', 'changed');
  await store.write('b:%', 'two');
  expect(statements[0]).toBe(`PRAGMA key = "x'${'07'.repeat(32)}'"`);
  expect(await store.read('a:1')).toBe('changed');
  await store.removeAll('b:%');
  expect(await store.read('b:%')).toBeNull();
  await store.removeAll('a:');
  expect(await store.read('a:1')).toBeNull();
});

it('writes nothing to the phone when the build cannot encrypt', async () => {
  const statements = database(false);
  const store = freshStore();
  await store.write('a', 'one');
  expect(statements).toEqual([]);
});
