import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

describe('health endpoints', () => {
  let api: StartedApi;

  beforeAll(async () => {
    api = await startApi();
  });

  afterAll(async () => {
    await api?.stop();
  });

  it('reports the API alive on /health', async () => {
    const response = await fetch(`${api.baseUrl}/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ data: { status: 'ok' } });
  });

  it('reports ready on /ready when Postgres and Redis are reachable', async () => {
    const response = await fetch(`${api.baseUrl}/ready`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ data: { postgres: 'up', redis: 'up' } });
  });

  it('answers /ready with 503 within seconds once Redis stops', async () => {
    await api.redis.stop();

    const started = Date.now();
    const response = await fetch(`${api.baseUrl}/ready`, {
      headers: { 'x-request-id': 'ready-check' },
    });

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Not ready',
        requestId: 'ready-check',
        details: [
          { field: 'postgres', message: 'up' },
          { field: 'redis', message: 'down' },
        ],
      },
    });
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  it('answers /ready with 503 once Postgres stops too', async () => {
    await api.postgres.stop();

    const response = await fetch(`${api.baseUrl}/ready`);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        details: [
          { field: 'postgres', message: 'down' },
          { field: 'redis', message: 'down' },
        ],
      },
    });
  });
});
