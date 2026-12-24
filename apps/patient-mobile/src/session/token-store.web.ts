let current: string | null = null;

/** Browsers have no secure storage, so the web preview forgets the session when the page reloads. */
export const tokenStore = {
  read: async () => current,
  write: async (token: string) => {
    current = token;
  },
  clear: async () => {
    current = null;
  },
};
