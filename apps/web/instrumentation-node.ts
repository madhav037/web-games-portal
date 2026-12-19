import * as Sentry from '@sentry/nextjs';
import { scrubEvent } from '@wgp/observability/scrub-event';
import { sentryDataCollection } from '@wgp/observability/sentry-options';
import type { Instrumentation } from 'next';
import {
  readApiBaseUrl,
  readCatalogRevalidateSeconds,
  readContactEmail,
  readIndexNowKey,
  readRevalidateSecret,
  readSentryDsn,
  readSentryEnvironment,
  readSiteIndexing,
  readSiteUrl,
} from './lib/env';

export function exitOnInvalidConfig(): void {
  try {
    readApiBaseUrl(process.env.API_BASE_URL);
    readCatalogRevalidateSeconds(process.env.CATALOG_REVALIDATE_SECONDS);
    readSiteUrl(process.env.SITE_URL);
    readContactEmail(process.env.CONTACT_EMAIL, readSiteIndexing(process.env.SITE_INDEXING));
    readIndexNowKey(process.env.INDEXNOW_KEY);
    readSentryDsn('SENTRY_DSN', process.env.SENTRY_DSN);
    if (!readRevalidateSecret(process.env.REVALIDATE_SECRET)) {
      console.warn(
        'REVALIDATE_SECRET is not set, so POST /api/revalidate refuses every call and pages refresh only every CATALOG_REVALIDATE_SECONDS',
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

export function startSentry(): void {
  const dsn = readSentryDsn('SENTRY_DSN', process.env.SENTRY_DSN);
  if (dsn) {
    Sentry.init({
      dsn,
      environment: readSentryEnvironment(process.env.SENTRY_ENVIRONMENT),
      release: process.env.SENTRY_RELEASE || undefined,
      dataCollection: sentryDataCollection,
      beforeSend: scrubEvent,
      initialScope: { tags: { app: 'web' } },
    });
  }
  console.log(JSON.stringify({ context: 'Sentry', sentry: dsn ? 'on' : 'off' }));
}

export function reportRequestError(
  ...[error, request, context]: Parameters<Instrumentation.onRequestError>
): void {
  Sentry.withScope((scope) => {
    scope.setTag('route', context.routePath);
    scope.setFingerprint(['{{ default }}', context.routePath]);
    Sentry.captureRequestError(error, request, context);
  });
}
