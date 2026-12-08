import { defineConfig, devices } from '@playwright/test';

const outageSpecs = 'outage/**';
const indexingOn = /indexing-on\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      testIgnore: [outageSpecs, indexingOn],
      use: { ...devices['Desktop Chrome'] },
    },
    { name: 'phone', testIgnore: [outageSpecs, indexingOn], use: { ...devices['Pixel 7'] } },
    { name: 'indexing-on', testMatch: indexingOn, use: { ...devices['Desktop Chrome'] } },
    { name: 'outage-warm', testMatch: 'outage/warm.spec.ts' },
    { name: 'outage-check', testMatch: 'outage/check.spec.ts' },
  ],
});
