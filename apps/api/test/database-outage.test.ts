import type { INestApplication } from '@nestjs/common';
import { applyMigrations } from '@wgp/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/common/env.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

const unavailable = {
  error: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'Service unavailable',
    requestId: 'outage-check',
  },
};

async function listGames(baseUrl: string): Promise<Response> {
  return fetch(`${baseUrl}/v1/games`, { headers: { 'x-request-id': 'outage-check' } });
}

describe('the API while Postgres is in trouble', () => {
  let api: StartedApi;
  let unreachable: INestApplication | undefined;

  beforeAll(async () => {
    api = await startApi();
  });

  afterAll(async () => {
    await unreachable?.close();
    await api?.stop();
  });

  it('keeps answering 500 for a query error that is not an outage', async () => {
    const response = await listGames(api.baseUrl);

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
  });

  it('answers 503 once a Postgres it was talking to stops', async () => {
    applyMigrations(api.postgres.getConnectionUri());
    expect((await listGames(api.baseUrl)).status).toBe(200);

    await api.postgres.stop();
    const response = await listGames(api.baseUrl);

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(unavailable);
  }, 30_000);

  it('answers 503 when Postgres was never reachable', async () => {
    unreachable = await createApp(
      loadEnv({
        PORT: '3001',
        DATABASE_URL: 'postgresql://wgp:wgp@127.0.0.1:1/wgp',
        REDIS_URL: api.redis.getConnectionUrl(),
        WEB_ORIGIN: webOrigin,
      }),
    );
    await unreachable.listen(0);

    const response = await listGames(await unreachable.getUrl());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual(unavailable);
  });
});
