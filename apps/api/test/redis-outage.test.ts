import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

describe('the API while Redis is down', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let cookie: string;
  let nextIp = 1;

  function call(method: string, path: string, sessionCookie?: string, body?: unknown) {
    return fetch(`${api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': `198.51.100.${nextIp++}`,
        'x-request-id': 'redis-outage-check',
        origin: webOrigin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(sessionCookie ? { cookie: sessionCookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      env: {
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
      },
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    cookie = await signInByEmail(call, resend, 'outage@example.com');
    await api.redis.stop();
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.app.close();
    await api?.postgres.stop();
    await resend?.stop();
  }, 60_000);

  it('reads a signed-in session from Postgres', async () => {
    const response = await call('GET', '/v1/me', cookie);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { id: expect.any(String), email: 'outage@example.com' },
    });
  });

  it('answers 503 SERVICE_UNAVAILABLE to a write that needs its rate limit', async () => {
    const response = await call('PUT', '/v1/ratings/golf-orbit', cookie, { value: 1 });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Service unavailable',
        requestId: 'redis-outage-check',
      },
    });
  });
});
