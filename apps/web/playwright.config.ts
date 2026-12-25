import { defineConfig, devices } from '@playwright/test';

const outageSpecs = 'outage/**';
const indexingOn = /indexing-on\.spec\.ts/;
const pwaSpec = /pwa\.spec\.ts/;
const adminSpec = /admin\.spec\.ts/;
const seededSpecs = 'seeded/**';
const healthCheck = /health-check\.spec\.ts/;
const sentryOff = /sentry-off\.spec\.ts/;
const consent = /consent\.spec\.ts/;
const roomsOff = /rooms-off\.spec\.ts/;
const swipeOff = /swipe-off\.spec\.ts/;
const ads = /(^|\/)ads\.spec\.ts$/;
const specialSpecs = [
  outageSpecs,
  indexingOn,
  pwaSpec,
  adminSpec,
  seededSpecs,
  healthCheck,
  sentryOff,
  consent,
  roomsOff,
  swipeOff,
  ads,
];

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      testIgnore: specialSpecs,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'phone',
      testIgnore: specialSpecs,
      use: { ...devices['Pixel 7'], serviceWorkers: 'block' },
    },
    { name: 'pwa', testMatch: pwaSpec, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'admin',
      testMatch: adminSpec,
      dependencies: ['desktop', 'phone', 'pwa'],
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    { name: 'indexing-on', testMatch: indexingOn, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'seeded-desktop',
      testMatch: seededSpecs,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'seeded-phone',
      testMatch: seededSpecs,
      use: { ...devices['Pixel 7'], serviceWorkers: 'block' },
    },
    { name: 'health-check', testMatch: healthCheck, use: { ...devices['Desktop Chrome'] } },
    { name: 'sentry-off', testMatch: sentryOff, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'consent-desktop',
      testMatch: consent,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'consent-phone',
      testMatch: consent,
      use: { ...devices['Pixel 7'], serviceWorkers: 'block' },
    },
    {
      name: 'rooms-off',
      testMatch: roomsOff,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'swipe-off',
      testMatch: swipeOff,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'ads-desktop',
      testMatch: ads,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block', timezoneId: 'Europe/Paris' },
    },
    {
      name: 'ads-phone',
      testMatch: ads,
      use: { ...devices['Pixel 7'], serviceWorkers: 'block', timezoneId: 'Europe/Paris' },
    },
    { name: 'outage-warm', testMatch: 'outage/warm.spec.ts' },
    { name: 'outage-check', testMatch: 'outage/check.spec.ts' },
  ],
});
