import * as Sentry from '@sentry/nextjs';
import { type FakeSentry, startFakeSentry } from '@wgp/observability/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reportRequestError, startSentry } from './instrumentation-node';

function apiDown(): Error {
  return new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED 127.0.0.1:3001') });
}

function renderOf(routePath: string): Parameters<typeof reportRequestError>[2] {
  return {
    routerKind: 'App Router',
    routePath,
    routeType: 'render',
    renderSource: 'react-server-components',
    revalidateReason: undefined,
  };
}

describe('server-rendering errors reported to Sentry', () => {
  let sentry: FakeSentry;

  beforeAll(async () => {
    sentry = await startFakeSentry();
    process.env.SENTRY_DSN = sentry.dsn;
    startSentry();
  });

  afterAll(async () => {
    await Sentry.close();
    await sentry.stop();
  });

  it('reports the same failure once per route, so an outage shows every route it broke', async () => {
    for (const [path, routePath] of [
      ['/game/one', '/game/[slug]'],
      ['/search?q=two', '/search'],
    ] as const) {
      reportRequestError(apiDown(), { path, method: 'GET', headers: {} }, renderOf(routePath));
    }
    await Sentry.flush(5000);

    const routes = (await sentry.events()).map((event) => event.tags?.route);
    expect(routes.toSorted()).toEqual(['/game/[slug]', '/search']);
  });
});
