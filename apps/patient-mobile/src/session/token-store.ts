import * as SecureStore from 'expo-secure-store';

const KEY = 'step-ai.session';

/** Keeps the session in the phone's keychain or keystore. It is never copied to another device. */
export const tokenStore = {
  read: () => SecureStore.getItemAsync(KEY),
  write: (token: string) =>
    SecureStore.setItemAsync(KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
