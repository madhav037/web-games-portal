import type { INestApplication } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations } from '@wgp/db';
import { type BlackHole, blackHoleProxy } from '@wgp/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { testEnv } from './start-api.js';

const listGames = (baseUrl: string) =>
  fetch(`${baseUrl}/v1/games`, {
    headers: { 'x-request-id': 'unanswered-check' },
    signal: AbortSignal.timeout(25_000),
  });

describe('the API while Postgres stops answering', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let proxy: BlackHole;
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    applyMigrations(postgres.getConnectionUri());
    proxy = await blackHoleProxy(new URL(postgres.getConnectionUri()));
    app = await createApp(testEnv(proxy.url, redis.getConnectionUrl()));
    await app.listen(0);
    baseUrl = await app.getUrl();
  }, 120_000);

  afterAll(async () => {
    proxy?.heal();
    await app?.close();
    await proxy?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  }, 60_000);

  it('answers 503 within seconds instead of waiting forever, and recovers once Postgres answers', async () => {
    expect((await listGames(baseUrl)).status).toBe(200);

    proxy.swallow();
    const startedAt = Date.now();
    const responses = await Promise.all(Array.from({ length: 12 }, () => listGames(baseUrl)));

    expect(Date.now() - startedAt).toBeLessThan(20_000);
    for (const response of responses) {
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Service unavailable',
          requestId: 'unanswered-check',
        },
      });
    }

    proxy.heal();
    expect((await listGames(baseUrl)).status).toBe(200);
  }, 60_000);
});
