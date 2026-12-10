import { applyMigrations } from '@wgp/db';
import { freePort } from '@wgp/observability/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { captureLogs } from './capture-logs.js';
import { type StartedApi, startApi, testEnv } from './start-api.js';

describe('API metrics', () => {
  let api: StartedApi;
  let metricsUrl: string;

  beforeAll(async () => {
    const port = await freePort();
    metricsUrl = `http://127.0.0.1:${port}/metrics`;
    api = await startApi([], { METRICS_PORT: String(port) });
    applyMigrations(api.postgres.getConnectionUri());
  });

  afterAll(async () => {
    await api?.stop();
  });

  it('counts requests and their duration by route template on the metrics port, never by raw path', async () => {
    expect((await fetch(`${api.baseUrl}/v1/games/no-such-secret-slug`)).status).toBe(404);
    expect((await fetch(`${api.baseUrl}/health`)).status).toBe(200);
    expect((await fetch(`${api.baseUrl}/ready`)).status).toBe(200);
    expect((await fetch(`${api.baseUrl}/v1/nope/raw-path-secret`)).status).toBe(404);

    const response = await fetch(metricsUrl);
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain(
      'wgp_http_requests_total{method="GET",route="/v1/games/:slug",status="404"} 1',
    );
    expect(body).toContain('wgp_http_requests_total{method="GET",route="/health",status="200"} 1');
    expect(body).toContain('wgp_http_requests_total{method="GET",route="/ready",status="200"} 1');
    expect(body).toContain(
      'wgp_http_requests_total{method="GET",route="unmatched",status="404"} 1',
    );
    expect(body).toContain(
      'wgp_http_request_duration_seconds_count{method="GET",route="/v1/games/:slug"} 1',
    );
    expect(body).toContain('process_resident_memory_bytes');
    expect(body).not.toContain('secret');
  });

  it('answers 404 for /metrics on the public port', async () => {
    expect((await fetch(`${api.baseUrl}/metrics`)).status).toBe(404);
    expect((await fetch(`${api.baseUrl}/v1/metrics`)).status).toBe(404);
  });

  it('serves no metrics and says so in one start-up line without METRICS_PORT', async () => {
    const lines = await captureLogs(async () => {
      const app = await createApp(
        testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl()),
      );
      await app.listen(0);
      expect((await fetch(`${await app.getUrl()}/health`)).status).toBe(200);
      await app.close();
    });

    expect(lines.filter((line) => 'metrics' in line)).toEqual([
      expect.objectContaining({ level: 'log', metrics: 'off' }),
    ]);
  });
});
