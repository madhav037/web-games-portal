import * as Sentry from '@sentry/node';
import { personalHeaders, scrubEvent } from './scrub-event.js';

export interface SentryEnv {
  SENTRY_DSN?: string;
  SENTRY_ENVIRONMENT: string;
  SENTRY_TRACES_SAMPLE_RATE: number;
}

export function startSentry(
  env: SentryEnv,
  { app, release }: { app: string; release?: string },
): boolean {
  if (!env.SENTRY_DSN) return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT,
    release,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { deny: personalHeaders },
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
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
