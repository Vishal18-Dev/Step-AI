import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { memoryStore, type Store } from './memory-store';

const DATABASE = 'step-ai.db';
const KEY = 'step-ai.database-key';

/** Makes the key on first use. Like the session, it never leaves this phone. */
async function databaseKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY);
  if (existing) return existing;
  // A database without its key, such as one restored from a backup, can never be read.
  await deleteDatabaseAsync(DATABASE).catch(() => undefined);
  const key = Array.from(await getRandomBytesAsync(32), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
  await SecureStore.setItemAsync(KEY, key, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}

function databaseStore(db: SQLiteDatabase): Store {
  return {
    read: async (key) =>
      (await db.getFirstAsync<{ value: string }>('SELECT value FROM entries WHERE key = ?', key))?.value ??
      null,
    write: async (key, value) => {
      await db.runAsync('INSERT OR REPLACE INTO entries (key, value) VALUES (?, ?)', key, value);
    },
    removeAll: async (prefix) => {
      await db.runAsync('DELETE FROM entries WHERE substr(key, 1, length(?)) = ?', prefix, prefix);
    },
  };
}

async function open(): Promise<Store> {
  const key = await databaseKey();
  const db = await openDatabaseAsync(DATABASE);
  // Without encryption support, SQLite ignores the key and would store everything readable.
  if (!(await db.getFirstAsync('PRAGMA cipher_version'))) {
    await db.closeAsync();
    // Expo Go never has it. A real build without it must fail instead of forgetting answers later.
    if (__DEV__) return memoryStore();
    throw new Error('This build cannot encrypt what it stores. Set useSQLCipher for expo-sqlite.');
  }
  await db.execAsync(`PRAGMA key = "x'${key}'"`);
  await db.execAsync(
    'CREATE TABLE IF NOT EXISTS entries (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
  );
  return databaseStore(db);
}

let opening: Promise<Store> | null = null;

function opened(): Promise<Store> {
  opening ??= open().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

/** What the app keeps on the phone, encrypted with a key held in the keychain or keystore. */
export const store: Store = {
  read: async (key) => (await opened()).read(key),
  write: async (key, value) => (await opened()).write(key, value),
  removeAll: async (prefix) => (await opened()).removeAll(prefix),
};
