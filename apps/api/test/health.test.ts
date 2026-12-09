import { applyMigrations } from '@wgp/db';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

describe('health endpoints', () => {
  let api: StartedApi;

  async function sql(text: string): Promise<void> {
    const client = new Client({ connectionString: api.postgres.getConnectionUri() });
    await client.connect();
    try {
      await client.query(text);
    } finally {
      await client.end();
    }
  }

  async function expectMigrationsNotReady(): Promise<void> {
    const response = await fetch(`${api.baseUrl}/ready`);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        details: [{ field: 'migrations', message: 'migrations are not all applied' }],
      },
    });
  }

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

  it('answers /ready with 503 on a database that has no migrations yet', async () => {
    await expectMigrationsNotReady();
  });

  it('reports ready on /ready once every migration is applied', async () => {
    applyMigrations(api.postgres.getConnectionUri());

    const response = await fetch(`${api.baseUrl}/ready`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      data: { postgres: 'up', migrations: 'up', redis: 'up' },
    });
  }, 30_000);

  it('answers /ready with 503 while the newest migration is rolled back', async () => {
    const newest = `(select migration_name from _prisma_migrations order by migration_name desc limit 1)`;
    await sql(
      `update _prisma_migrations set rolled_back_at = now() where migration_name = ${newest}`,
    );

    await expectMigrationsNotReady();

    await sql('update _prisma_migrations set rolled_back_at = null');
  });

  it('stays ready when the database has a migration this build does not know', async () => {
    await sql(
      `insert into _prisma_migrations (id, checksum, migration_name, finished_at, applied_steps_count)
       values ('from-a-newer-build', '', '99999999999999_newer', now(), 1)`,
    );

    const response = await fetch(`${api.baseUrl}/ready`);

    expect(response.status).toBe(200);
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
        details: [{ field: 'redis', message: 'redis is unreachable' }],
      },
    });
    expect(Date.now() - started).toBeLessThan(3_000);
  }, 30_000);

  it('answers /ready with 503 once Postgres stops too', async () => {
    await api.postgres.stop();

    const response = await fetch(`${api.baseUrl}/ready`);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        details: [
          { field: 'postgres', message: 'postgres is unreachable' },
          { field: 'redis', message: 'redis is unreachable' },
        ],
      },
    });
  }, 30_000);
});
