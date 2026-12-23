import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';
import {
  readAdsenseClient,
  readAdsenseSlots,
  readGa4MeasurementId,
  readSentryDsn,
  readSentryEnvironment,
} from './lib/env';

readSentryDsn('NEXT_PUBLIC_SENTRY_DSN', process.env.NEXT_PUBLIC_SENTRY_DSN);
readGa4MeasurementId(process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID);
readAdsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT);
readAdsenseSlots(process.env.NEXT_PUBLIC_ADSENSE_SLOTS);

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  experimental: { globalNotFound: true },
  redirects: async () => [{ source: '/recent', destination: '/library', permanent: true }],
  serverExternalPackages: ['@sentry/nextjs'],
  env: {
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: readSentryEnvironment(process.env.SENTRY_ENVIRONMENT),
    NEXT_PUBLIC_SENTRY_RELEASE: process.env.SENTRY_RELEASE ?? '',
  },
  compiler: { define: { __SENTRY_TRACING__: false, __SENTRY_DEBUG__: false } },
};

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

export default sentryAuthToken
  ? withSentryConfig(nextConfig, {
      authToken: sentryAuthToken,
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      release: { name: process.env.SENTRY_RELEASE },
      sourcemaps: { delete: true },
      telemetry: false,
      silent: true,
    })
  : nextConfig;
