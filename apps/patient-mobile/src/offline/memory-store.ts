export interface Store {
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<void>;
  /** Removes every entry whose key starts with this. */
  removeAll: (prefix: string) => Promise<void>;
}

/** Forgets everything when the app closes. */
export function memoryStore(): Store {
  const entries = new Map<string, string>();
  return {
    read: async (key) => entries.get(key) ?? null,
    write: async (key, value) => void entries.set(key, value),
    removeAll: async (prefix) => {
      for (const key of [...entries.keys()]) if (key.startsWith(prefix)) entries.delete(key);
    },
  };
}
