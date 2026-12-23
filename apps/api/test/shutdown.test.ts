import { Agent, request } from 'node:http';
import { applyMigrations } from '@wgp/db';
import { Redis } from 'ioredis';
import { afterEach, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

const webOrigin = 'http://localhost:3000';

function get(url: string, agent: Agent): Promise<number> {
  return new Promise((resolve, reject) => {
    request(url, { agent }, (response) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode ?? 0));
    })
      .on('error', reject)
      .end();
  });
}

function closedWithin(api: StartedApi, ms: number): Promise<boolean> {
  return Promise.race([
    api.app.close().then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
}

describe('API shutdown', () => {
  let api: StartedApi | undefined;

  afterEach(async () => {
    await Promise.all([api?.postgres.stop(), api?.redis.stop()]);
    api = undefined;
  });

  it('finishes shutting down while a client keeps sending requests on a kept-alive connection', async () => {
    api = await startApi();
    applyMigrations(api.postgres.getConnectionUri());
    const agent = new Agent({ keepAlive: true, maxSockets: 10 });
    let sending = true;
    const statuses: (number | string)[] = [];
    const client = async () => {
      let connected = true;
      while (sending && connected) {
        statuses.push(
          await get(`${api?.baseUrl}/v1/games?limit=24`, agent).catch(
            (error: NodeJS.ErrnoException) => {
              connected = false;
              return error.code ?? 'error';
            },
          ),
        );
      }
    };
    const clients = Array.from({ length: 10 }, client);
    while (statuses.length < 100) await new Promise((resolve) => setTimeout(resolve, 10));

    const closed = await closedWithin(api, 5_000);
    sending = false;
    await Promise.all(clients);
    agent.destroy();

    expect(closed).toBe(true);
    expect(statuses.filter((status) => typeof status === 'number' && status !== 200)).toEqual([]);
  });

  it('answers a request that was in flight when shutdown began', async () => {
    api = await startApi();
    const redis = new Redis(api.redis.getConnectionUrl());
    await redis.call('CLIENT', 'PAUSE', '600', 'WRITE');
    const inFlight = fetch(`${api.baseUrl}/v1/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: webOrigin },
      body: JSON.stringify({
        events: [
          {
            type: 'play_start',
            gameSlug: 'golf-orbit',
            viewId: '5b0d6c1e-8f0a-4c43-9d8e-2a7c1f3b9e10',
            seq: 0,
          },
        ],
      }),
    });
    await new Promise((resolve) => setTimeout(resolve, 150));

    const closing = api.app.close();
    const response = await inFlight;
    await closing;
    redis.disconnect();

    expect(response.status).toBe(202);
  });
});
