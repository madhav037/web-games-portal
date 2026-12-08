import { defineConfig, devices } from '@playwright/test';

const pwaSpec = /pwa\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      testIgnore: pwaSpec,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'phone',
      testIgnore: pwaSpec,
      use: { ...devices['Pixel 7'], serviceWorkers: 'block' },
    },
    { name: 'pwa', testMatch: pwaSpec, use: { ...devices['Desktop Chrome'] } },
  ],
});
