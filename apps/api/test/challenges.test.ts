import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

interface CreatedChallenge {
  data: { code: string; url: string; message: string };
}

interface Challenge {
  data: { code: string; gameSlug: string; messageKey: string; message: string };
}

const codePattern = /^[a-hjkmnp-z2-9]{8}$/;

describe('Challenge links over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let nextIp = 1;

  const freshIp = () => `203.0.113.${nextIp++}`;

  function create(body: unknown, ip = freshIp()): Promise<Response> {
    return fetch(`${api.baseUrl}/v1/challenges`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    });
  }

  async function createFor(gameSlug: string): Promise<CreatedChallenge['data']> {
    const response = await create({ gameSlug, messageKey: 'play-with-me' });
    expect(response.status).toBe(201);
    return ((await response.json()) as CreatedChallenge).data;
  }

  const read = (code: string) => fetch(`${api.baseUrl}/v1/challenges/${code}`);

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
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  it('creates a Challenge link for an active Game with a short code on the site', async () => {
    const response = await create({ gameSlug: 'golf-orbit', messageKey: 'play-with-me' });

    expect(response.status).toBe(201);
    const body = (await response.json()) as CreatedChallenge;
    expect(Object.keys(body)).toEqual(['data']);
    expect(body.data.code).toMatch(codePattern);
    expect(body.data.url).toBe(`${webOrigin}/c/${body.data.code}`);
    expect(body.data.message).toBe('Play this with me');
  });

  it('gives each Challenge link its own code', async () => {
    const codes = new Set<string>();
    for (let link = 0; link < 5; link += 1) codes.add((await createFor('golf-orbit')).code);

    expect(codes.size).toBe(5);
  });

  it('answers GAME_NOT_FOUND for a Hidden or unknown Game', async () => {
    for (const gameSlug of ['sudoku-online', 'no-such-game']) {
      const response = await create({ gameSlug, messageKey: 'play-with-me' });

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    }
  });

  it('rejects an unknown message key and free text', async () => {
    for (const body of [
      { gameSlug: 'golf-orbit', messageKey: 'say-anything' },
      { gameSlug: 'golf-orbit', messageKey: 'play-with-me', message: 'hello' },
      { gameSlug: 'golf-orbit' },
    ]) {
      const response = await create(body);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
  });

  it('reads a Challenge link back in any letter case', async () => {
    const { code } = await createFor('golf-orbit');

    for (const asTyped of [code, code.toUpperCase()]) {
      const response = await read(asTyped);

      expect(response.status).toBe(200);
      expect((await response.json()) as Challenge).toEqual({
        data: {
          code,
          gameSlug: 'golf-orbit',
          messageKey: 'play-with-me',
          message: 'Play this with me',
        },
      });
    }
  });

  it('keeps the line the sender picked and reads it back', async () => {
    const response = await create({ gameSlug: 'golf-orbit', messageKey: 'your-turn' });
    const { code, message } = ((await response.json()) as CreatedChallenge).data;

    expect(message).toBe('Your turn next!');
    expect(((await (await read(code)).json()) as Challenge).data).toMatchObject({
      messageKey: 'your-turn',
      message: 'Your turn next!',
    });
  });

  it('lists every preset line, the default first, as a cacheable read', async () => {
    const response = await fetch(`${api.baseUrl}/v1/challenges/lines`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toMatch(/^public/);
    expect(await response.json()).toEqual({
      data: [
        { key: 'play-with-me', text: 'Play this with me' },
        { key: 'try-this-one', text: 'You have to try this one' },
        { key: 'your-turn', text: 'Your turn next!' },
        { key: 'beat-me', text: 'Think you can beat me?' },
      ],
    });
  });

  it('answers CHALLENGE_NOT_FOUND for an unknown or malformed code', async () => {
    for (const code of ['abcdefgh', 'short', 'o0l1io0l']) {
      const response = await read(code);

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'CHALLENGE_NOT_FOUND' } });
    }
  });

  it('counts each open with a 204', async () => {
    const { code } = await createFor('golf-orbit');

    for (let open = 0; open < 2; open += 1) {
      const response = await fetch(`${api.baseUrl}/v1/challenges/${code.toUpperCase()}/opens`, {
        method: 'POST',
      });
      expect(response.status).toBe(204);
    }

    const stored = await prisma.challenge.findUniqueOrThrow({ where: { code } });
    expect(stored.opens).toBe(2n);
  });

  it('answers CHALLENGE_NOT_FOUND when opening an unknown code', async () => {
    const response = await fetch(`${api.baseUrl}/v1/challenges/abcdefgh/opens`, {
      method: 'POST',
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'CHALLENGE_NOT_FOUND' } });
  });

  it('answers 429 RATE_LIMITED on the 21st creation from one IP in an hour', async () => {
    const ip = freshIp();
    for (let link = 0; link < 20; link += 1) {
      const response = await create({ gameSlug: 'golf-orbit', messageKey: 'play-with-me' }, ip);
      expect(response.status).toBe(201);
    }

    const limited = await create({ gameSlug: 'golf-orbit', messageKey: 'play-with-me' }, ip);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });

    const otherIp = await create({ gameSlug: 'golf-orbit', messageKey: 'play-with-me' });
    expect(otherIp.status).toBe(201);
  });
});
