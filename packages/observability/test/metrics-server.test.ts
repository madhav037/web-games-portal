import { afterEach, describe, expect, it } from 'vitest';
import {
  Counter,
  MetricsEndpoint,
  metricNames,
  metricsRegistry,
  startMetricsServer,
} from '../src/index.js';
import { freePort } from '../src/testing.js';

describe('metrics server', () => {
  const stops: (() => Promise<void>)[] = [];

  afterEach(async () => {
    await Promise.all(stops.splice(0).map((stop) => stop()));
  });

  it('answers GET /metrics with the registry in Prometheus text format and 404 for anything else', async () => {
    const registry = metricsRegistry();
    new Counter({
      name: metricNames.jobs,
      help: 'probe',
      labelNames: ['job', 'outcome'],
      registers: [registry],
    }).inc({ job: 'feed-sync', outcome: 'completed' });
    const port = await freePort();
    const server = await startMetricsServer(port, registry);
    stops.push(() => server.close());

    const metrics = await fetch(`http://127.0.0.1:${port}/metrics`);
    expect(metrics.status).toBe(200);
    expect(metrics.headers.get('content-type')).toContain('text/plain');
    const body = await metrics.text();
    expect(body).toContain('wgp_jobs_total{job="feed-sync",outcome="completed"} 1');
    expect(body).toContain('process_cpu_user_seconds_total');

    expect((await fetch(`http://127.0.0.1:${port}/`)).status).toBe(404);
    expect((await fetch(`http://127.0.0.1:${port}/metrics`, { method: 'POST' })).status).toBe(404);
  });

  it('stops listening once closed', async () => {
    const port = await freePort();
    const server = await startMetricsServer(port, metricsRegistry());

    await server.close();

    await expect(fetch(`http://127.0.0.1:${port}/metrics`)).rejects.toThrow();
  });

  it('serves on bootstrap and closes on shutdown, or logs that metrics are off without a port', async () => {
    const lines: unknown[] = [];
    const logger = { log: (line: unknown) => lines.push(line) };
    const port = await freePort();
    const endpoint = new MetricsEndpoint(port, metricsRegistry(), logger);

    await endpoint.onApplicationBootstrap();
    expect((await fetch(`http://127.0.0.1:${port}/metrics`)).status).toBe(200);
    await endpoint.onApplicationShutdown();
    await expect(fetch(`http://127.0.0.1:${port}/metrics`)).rejects.toThrow();

    const off = new MetricsEndpoint(undefined, metricsRegistry(), logger);
    await off.onApplicationBootstrap();
    await off.onApplicationShutdown();

    expect(lines).toEqual([{ metrics: 'on', port }, { metrics: 'off' }]);
  });
});
