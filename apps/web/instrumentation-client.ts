import { whenLoadedAndIdle } from './lib/after-load';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  whenLoadedAndIdle(() => {
    import('./lib/browser-sentry')
      .then(({ startBrowserSentry }) => startBrowserSentry(dsn))
      .catch(() => undefined);
  });
}
