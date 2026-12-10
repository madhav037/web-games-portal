import { init } from '@sentry/nextjs';
import { scrubEvent } from '@wgp/observability/scrub-event';
import { sentryDataCollection } from '@wgp/observability/sentry-options';

export function startBrowserSentry(dsn: string): void {
  init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
    dataCollection: sentryDataCollection,
    beforeSend: scrubEvent,
    initialScope: { tags: { app: 'web' } },
  });
}
