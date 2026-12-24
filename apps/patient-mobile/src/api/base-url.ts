export function apiBaseUrl(): string {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) throw new Error('EXPO_PUBLIC_API_URL is not set. Copy .env.example to .env.local.');
  if (!__DEV__ && !url.startsWith('https://')) {
    throw new Error('A released app may only talk to the API over HTTPS.');
  }
  return url;
}
