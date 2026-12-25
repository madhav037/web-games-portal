import { randomUUID } from 'node:crypto';
import { BullMqJobQueue, type PlayEventsPayloadV1 } from '@wgp/jobs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

describe('Play events over HTTP', () => {
  let api: StartedApi;
  let jobQueue: BullMqJobQueue;
  let received: PlayEventsPayloadV1[];
  let nextIp = 1;

  const freshIp = () => `203.0.113.${nextIp++}`;

  const playStart = (gameSlug = 'golf-orbit') => ({
    type: 'play_start',
    gameSlug,
    viewId: randomUUID(),
    seq: 0,
  });

  function send(
    body: unknown,
    { ip = freshIp(), headers = {} }: { ip?: string; headers?: Record<string, string> } = {},
  ): Promise<Response> {
    return fetch(`${api.baseUrl}/v1/events`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: webOrigin,
        'sec-fetch-site': 'same-origin',
        'x-forwarded-for': ip,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    api = await startApi();
    jobQueue = new BullMqJobQueue(api.redis.getConnectionUrl(), () => undefined);
    jobQueue.process('play-events', async (payload) => {
      received.push(payload);
    });
  });

  beforeEach(() => {
    received = [];
  });

  afterAll(async () => {
    await jobQueue?.close();
    await api?.stop();
  });

  it('answers 202 with no body and enqueues one versioned play-events job', async () => {
    const events = [playStart(), { ...playStart('master-chess'), seq: 3 }];
    const before = Date.now();

    const response = await send({ events });

    expect(response.status).toBe(202);
    expect(await response.text()).toBe('');
    expect(response.headers.get('cache-control')).toBe('no-store');
    await vi.waitFor(() => expect(received).toHaveLength(1), { timeout: 10_000 });
    const [job] = received;
    expect(job).toEqual({ version: 1, receivedAt: expect.any(String) as string, events });
    expect(Date.parse(job?.receivedAt ?? '')).toBeGreaterThanOrEqual(before - 1_000);
  });

  it('accepts a play_time with its duration', async () => {
    const response = await send({
      events: [{ ...playStart(), type: 'play_time', seq: 1, durationMs: 60_000 }],
    });

    expect(response.status).toBe(202);
    await vi.waitFor(() => expect(received).toHaveLength(1), { timeout: 10_000 });
  });

  it('queues a Swipe feed source with its event and keeps events without one unchanged', async () => {
    const swipe = { ...playStart(), source: 'swipe' };
    const plain = playStart('master-chess');

    const response = await send({ events: [swipe, plain] });

    expect(response.status).toBe(202);
    await vi.waitFor(() => expect(received).toHaveLength(1), { timeout: 10_000 });
    expect(received[0]?.events).toEqual([swipe, plain]);
  });

  it('rejects invalid batches with VALIDATION_FAILED', async () => {
    const valid = playStart();
    for (const body of [
      {},
      { events: [] },
      { events: Array.from({ length: 21 }, (_, seq) => ({ ...valid, seq })) },
      { events: [{ ...valid, type: 'play_end' }] },
      { events: [{ ...valid, gameSlug: 'Not A Slug' }] },
      { events: [{ ...valid, viewId: 'not-a-uuid' }] },
      { events: [{ ...valid, seq: -1 }] },
      { events: [{ ...valid, seq: 10_001 }] },
      { events: [{ ...valid, durationMs: 1_000 }] },
      { events: [{ ...valid, type: 'play_time' }] },
      { events: [{ ...valid, type: 'play_time', durationMs: 65_001 }] },
      { events: [{ ...valid, type: 'play_time', durationMs: 0 }] },
      { events: [{ ...valid, accountId: 'someone' }] },
      { events: [{ ...valid, source: 'game_page' }] },
      { events: [{ ...valid, source: null }] },
    ]) {
      const response = await send(body);

      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
    expect(received).toEqual([]);
  });

  it('rejects a write from another site with FORBIDDEN_ORIGIN', async () => {
    const foreign: Record<string, string>[] = [
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
    ];
    for (const headers of foreign) {
      const response = await send({ events: [playStart()] }, { headers });

      expect(response.status, JSON.stringify(headers)).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
    }
  });

  it('answers 429 RATE_LIMITED on the 31st request of one page view in a minute, whatever its IP', async () => {
    const event = playStart();
    for (let seq = 0; seq < 30; seq += 1) {
      expect((await send({ events: [{ ...event, seq }] })).status).toBe(202);
    }

    const limited = await send({ events: [playStart(), { ...event, seq: 30 }] });

    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });

  it('accepts 600 requests a minute from devices behind one IP, and a page view over its own limit uses up none of them', async () => {
    const ip = freshIp();
    const statuses = async (count: number, event: () => ReturnType<typeof playStart>) => {
      const answers: number[] = [];
      while (answers.length < count) {
        const size = Math.min(50, count - answers.length);
        answers.push(
          ...(await Promise.all(
            Array.from({ length: size }, async () => {
              const response = await send({ events: [event()] }, { ip });
              await response.text();
              return response.status;
            }),
          )),
        );
      }
      return answers;
    };
    const runaway = playStart();

    const runawayStatuses = await statuses(50, () => runaway);
    expect(runawayStatuses.filter((status) => status === 202)).toHaveLength(30);
    expect(runawayStatuses.filter((status) => status === 429)).toHaveLength(20);

    expect(new Set(await statuses(570, () => playStart()))).toEqual(new Set([202]));
    const limited = await send({ events: [playStart()] }, { ip });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });

    expect((await send({ events: [playStart()] })).status).toBe(202);
  }, 50_000);

  it('logs the request id and the event count, never the IP or the view id', async () => {
    const written: string[] = [];
    const spies = [process.stdout, process.stderr].map((stream) =>
      vi.spyOn(stream, 'write').mockImplementation((chunk: string | Uint8Array) => {
        written.push(String(chunk));
        return true;
      }),
    );
    const ip = '198.51.100.77';
    const event = playStart();
    try {
      const response = await send(
        { events: [event, { ...event, seq: 1 }] },
        { ip, headers: { 'x-request-id': 'events-log-check' } },
      );
      expect(response.status).toBe(202);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }

    const logs = written.join('');
    expect(logs).not.toContain(ip);
    expect(logs).not.toContain(event.viewId);
    const lines = logs
      .split('\n')
      .filter((line) => line.includes('events-log-check'))
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => line.context !== 'Request');
    expect(lines).toEqual([
      expect.objectContaining({ requestId: 'events-log-check', message: 'Queued 2 play events' }),
    ]);
  });

  it('answers 503 SERVICE_UNAVAILABLE when Redis is down', async () => {
    await jobQueue.close();
    await api.redis.stop();

    const response = await send({ events: [playStart()] });

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'SERVICE_UNAVAILABLE' } });
  }, 30_000);
});
