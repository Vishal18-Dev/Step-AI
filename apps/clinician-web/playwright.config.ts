import { defineConfig, devices } from '@playwright/test';

// Expects the API and this website to be running, with synthetic data added. See the README.
export default defineConfig({
  testDir: './e2e',
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.WEB_URL ?? 'http://localhost:3000',
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
