import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { captureLogs } from '@wgp/observability/testing';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

const sameOrigin = { origin: webOrigin, 'sec-fetch-site': 'same-origin' };

describe('Report a problem over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let nextIp = 1;

  const freshIp = () => `198.51.100.${nextIp++}`;

  function report(
    body: unknown,
    ip = freshIp(),
    headers: Record<string, string> = sameOrigin,
  ): Promise<Response> {
    return fetch(`${api.baseUrl}/v1/reports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...headers },
      body: JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    api = await startApi();
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    await prisma.game.update({
      where: { slug: 'sudoku-online' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
    await prisma.game.update({ where: { slug: 'tile-valley' }, data: { status: 'broken' } });
  });

  beforeEach(async () => {
    await prisma.report.deleteMany();
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  it('stores a report for an active Game and answers 202 with no body and no-store', async () => {
    const response = await report({ gameSlug: 'golf-orbit', reason: 'not-loading' });

    expect(response.status).toBe(202);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('');
    const game = await prisma.game.findUniqueOrThrow({ where: { slug: 'golf-orbit' } });
    const stored = await prisma.report.findMany();
    expect(stored).toEqual([
      expect.objectContaining({
        targetType: 'game',
        gameId: game.id,
        reason: 'notLoading',
        status: 'open',
      }),
    ]);
  });

  it('stores each of the four reasons', async () => {
    for (const reason of ['not-loading', 'stuck', 'not-family-safe', 'other']) {
      expect((await report({ gameSlug: 'golf-orbit', reason })).status).toBe(202);
    }

    const reasons = (await prisma.report.findMany({ orderBy: { createdAt: 'asc' } })).map(
      (stored) => stored.reason,
    );
    expect(reasons.sort()).toEqual(['notFamilySafe', 'notLoading', 'other', 'stuck']);
  });

  it('rejects an unknown reason, a missing slug and free text with VALIDATION_FAILED', async () => {
    for (const body of [
      { gameSlug: 'golf-orbit', reason: 'boring' },
      { reason: 'stuck' },
      { gameSlug: 'golf-orbit', reason: 'other', note: 'it is bad' },
    ]) {
      const response = await report(body);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
    expect(await prisma.report.count()).toBe(0);
  });

  it('answers GAME_NOT_FOUND for an unknown, Hidden or broken Game', async () => {
    for (const gameSlug of ['no-such-game', 'sudoku-online', 'tile-valley']) {
      const response = await report({ gameSlug, reason: 'not-loading' });

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    }
    expect(await prisma.report.count()).toBe(0);
  });

  it('answers 429 RATE_LIMITED on the 11th report from one IP in an hour', async () => {
    const ip = freshIp();
    for (let sent = 0; sent < 10; sent += 1) {
      expect((await report({ gameSlug: 'golf-orbit', reason: 'stuck' }, ip)).status).toBe(202);
    }

    const limited = await report({ gameSlug: 'golf-orbit', reason: 'stuck' }, ip);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    expect(await prisma.report.count()).toBe(10);

    expect((await report({ gameSlug: 'golf-orbit', reason: 'stuck' })).status).toBe(202);
  });

  it('refuses a cross-site write with FORBIDDEN_ORIGIN and stores nothing', async () => {
    const crossSite: Record<string, string>[] = [
      { origin: 'https://evil.example' },
      { 'sec-fetch-site': 'cross-site' },
      { origin: webOrigin, 'sec-fetch-site': 'same-site' },
    ];
    for (const headers of crossSite) {
      const response = await report(
        { gameSlug: 'golf-orbit', reason: 'other' },
        freshIp(),
        headers,
      );

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
    }
    expect(await prisma.report.count()).toBe(0);
  });

  it('logs the request id, slug and reason, and never the IP or user agent', async () => {
    const ip = '192.0.2.77';
    const logs = await captureLogs(async () => {
      const response = await report({ gameSlug: 'golf-orbit', reason: 'stuck' }, ip, {
        ...sameOrigin,
        'user-agent': 'ReportProbe/1.0',
        'x-request-id': 'report-log-probe',
      });
      expect(response.status).toBe(202);
    });

    expect(logs).toContainEqual(
      expect.objectContaining({
        requestId: 'report-log-probe',
        event: 'report',
        gameSlug: 'golf-orbit',
        reason: 'stuck',
      }),
    );
    const written = JSON.stringify(logs);
    expect(written).not.toContain(ip);
    expect(written).not.toContain('ReportProbe');
  });

  it('lists the four reasons with their text as a cacheable read', async () => {
    const response = await fetch(`${api.baseUrl}/v1/reports/reasons`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toMatch(/^public/);
    expect(await response.json()).toEqual({
      data: [
        { key: 'not-loading', text: 'The game doesn’t load' },
        { key: 'stuck', text: 'It freezes or gets stuck' },
        { key: 'not-family-safe', text: 'It isn’t suitable for everyone' },
        { key: 'other', text: 'Something else' },
      ],
    });
  });
});
