import * as Sentry from '@sentry/node';
import { scrubEvent } from './scrub-event.js';
import type { SentryEnv } from './sentry-env.js';
import { sentryDataCollection } from './sentry-options.js';

export function startSentry(
  env: SentryEnv,
  { app, release }: { app: string; release?: string },
): boolean {
  if (!env.SENTRY_DSN) return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT,
    release,
    dataCollection: sentryDataCollection,
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    beforeSend: scrubEvent,
    beforeSendTransaction: scrubEvent,
    initialScope: { tags: { app } },
  });
  return true;
}

export function captureError(error: unknown, tags: Record<string, string>): void {
  Sentry.captureException(error, { tags });
}
