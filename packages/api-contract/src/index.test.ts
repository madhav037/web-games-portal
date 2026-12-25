import { describe, expect, it } from 'vitest';
import { createAdminApiClient } from './admin.js';
import { ApiError, createApiClient } from './index.js';
import { createRoomChatApiClient } from './room-chat.js';

const game = {
  slug: 'master-chess',
  title: 'Master Chess',
  embedUrl: 'https://playgama.com/export/game/master-chess',
  thumbnailUrl: 'https://static.playgama.com/master-chess.png',
  publishedAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-30T10:00:00.000Z',
  featured: false,
};

function respondWith(status: number, body: string, headers: Record<string, string> = {}) {
  const requests: Request[] = [];
  const client = createApiClient({
    baseUrl: 'http://api.test',
    fetch: async (request) => {
      requests.push(request);
      return new Response(body || null, { status, headers });
    },
  });
  return { client, requests };
}

describe('API client', () => {
  it('lists Games with the query and returns their data and meta', async () => {
    const { client, requests } = respondWith(
      200,
      JSON.stringify({ data: [game], meta: { nextCursor: 'next' } }),
      { 'content-type': 'application/json' },
    );

    const page = await client.listGames({ cursor: 'abc', limit: 5 });

    expect(page).toEqual({ data: [game], meta: { nextCursor: 'next' } });
    expect(requests[0]?.url).toBe('http://api.test/v1/games?cursor=abc&limit=5');
  });

  it('reads the Catalog summary out of its envelope', async () => {
    const { client, requests } = respondWith(200, JSON.stringify({ data: { gameCount: 106 } }), {
      'content-type': 'application/json',
    });

    expect(await client.getCatalogSummary()).toEqual({ gameCount: 106 });
    expect(requests[0]?.url).toBe('http://api.test/v1/catalog');
  });

  it("returns today's pick", async () => {
    const pick = { ...game, description: 'Draw paths for penguins.' };
    const { client, requests } = respondWith(200, JSON.stringify({ data: pick }), {
      'content-type': 'application/json',
    });

    expect(await client.getTodaysPick()).toEqual(pick);
    expect(requests[0]?.url).toBe('http://api.test/v1/todays-pick');
  });

  it('returns a random Game', async () => {
    const { client, requests } = respondWith(200, JSON.stringify({ data: game }), {
      'content-type': 'application/json',
    });

    expect(await client.getRandomGame()).toEqual(game);
    expect(requests[0]?.url).toBe('http://api.test/v1/random-game');
  });

  it('searches with the query and returns the found Games', async () => {
    const { client, requests } = respondWith(
      200,
      JSON.stringify({ data: [game], meta: { nextCursor: null } }),
      { 'content-type': 'application/json' },
    );

    expect(await client.searchGames({ q: 'chess', limit: 5 })).toEqual({
      data: [game],
      meta: { nextCursor: null },
    });
    expect(requests[0]?.url).toBe('http://api.test/v1/search?q=chess&limit=5');
  });

  it('reads one Tag out of its envelope', async () => {
    const tag = { slug: 'brain-training', name: 'brain training', gameCount: 4 };
    const { client, requests } = respondWith(200, JSON.stringify({ data: tag }), {
      'content-type': 'application/json',
    });

    expect(await client.getTag('brain-training')).toEqual(tag);
    expect(requests[0]?.url).toBe('http://api.test/v1/tags/brain-training');
  });

  it('lists Tags with the cursor and limit and returns their data and meta', async () => {
    const list = {
      data: [{ slug: 'brain-training', name: 'brain training', gameCount: 4 }],
      meta: { nextCursor: null },
    };
    const { client, requests } = respondWith(200, JSON.stringify(list), {
      'content-type': 'application/json',
    });

    expect(await client.listTags({ cursor: 'abc', limit: 500 })).toEqual(list);
    expect(requests[0]?.url).toBe('http://api.test/v1/tags?cursor=abc&limit=500');
  });

  it('lists the indexable Games like pages with the cursor and limit', async () => {
    const list = {
      data: [{ slug: 'tile-valley', updatedAt: '2026-12-01T08:00:00.000Z' }],
      meta: { nextCursor: 'next' },
    };
    const { client, requests } = respondWith(200, JSON.stringify(list), {
      'content-type': 'application/json',
    });

    expect(await client.listGamesLikePages({ cursor: 'abc', limit: 500 })).toEqual(list);
    expect(requests[0]?.url).toBe('http://api.test/v1/games-like?cursor=abc&limit=500');
  });

  it('throws an ApiError carrying the code, requestId and status from the error envelope', async () => {
    const { client } = respondWith(
      400,
      JSON.stringify({
        error: { code: 'VALIDATION_FAILED', message: 'Invalid request', requestId: 'req-1' },
      }),
      { 'content-type': 'application/json' },
    );

    const failure = await client.listGames({ limit: 500 }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      requestId: 'req-1',
      message: 'Invalid request',
    });
  });

  it('throws an ApiError carrying the details of a refused room message', async () => {
    const client = createRoomChatApiClient({
      baseUrl: 'http://api.test',
      fetch: async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'MESSAGE_BLOCKED',
              message: 'This message cannot be sent',
              requestId: 'req-9',
              details: [{ field: 'body', message: 'link' }],
            },
          }),
          { status: 422, headers: { 'content-type': 'application/json' } },
        ),
    });

    const failure = await client
      .sendMessage('abcdefgh', 'www.x.com')
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 422,
      code: 'MESSAGE_BLOCKED',
      details: [{ field: 'body', message: 'link' }],
    });
  });

  it('lists the Games similar to one Game with the limit and returns the list', async () => {
    const similar = { ...game, category: { slug: 'board-card', name: 'Board & Card' } };
    const { client, requests } = respondWith(
      200,
      JSON.stringify({ data: [similar], meta: { nextCursor: null } }),
      { 'content-type': 'application/json' },
    );

    const page = await client.listSimilarGames('golf-orbit', { limit: 3 });

    expect(page.data).toEqual([similar]);
    expect(requests[0]?.url).toBe('http://api.test/v1/games/golf-orbit/similar?limit=3');
  });

  it('reads the close matches of one Game for its games-like page', async () => {
    const gamesLike = {
      game: {
        slug: 'golf-orbit',
        title: 'Golf Orbit',
        thumbnailUrl: game.thumbnailUrl,
        categories: [],
        tags: [],
      },
      matchCount: 1,
      indexable: false,
      games: [],
    };
    const { client, requests } = respondWith(200, JSON.stringify({ data: gamesLike }), {
      'content-type': 'application/json',
    });

    expect(await client.getGamesLike('golf-orbit')).toEqual(gamesLike);
    expect(requests[0]?.url).toBe('http://api.test/v1/games/golf-orbit/games-like');
  });

  it.each([
    ['listPopularGames', 'popular-games'],
    ['listTrendingGames', 'trending-games'],
  ] as const)('%s lists the ranked Games with the limit and their counts', async (method, path) => {
    const ranked = { ...game, plays: 1380, minutes: 4200 };
    const { client, requests } = respondWith(
      200,
      JSON.stringify({ data: [ranked], meta: { nextCursor: null } }),
      { 'content-type': 'application/json' },
    );

    const page = await client[method]({ limit: 24 });

    expect(page.data).toEqual([ranked]);
    expect(requests[0]?.url).toBe(`http://api.test/v1/${path}?limit=24`);
  });

  it('lists the Swipe feed', async () => {
    const swipeGame = {
      ...game,
      howToPlay: 'Tap to jump.',
      orientation: 'portrait',
      likedPercent: 90,
    };
    const { client, requests } = respondWith(
      200,
      JSON.stringify({ data: [swipeGame], meta: { nextCursor: null } }),
      { 'content-type': 'application/json' },
    );

    expect((await client.listSwipeFeed()).data).toEqual([swipeGame]);
    expect(requests[0]?.url).toBe('http://api.test/v1/swipe-feed');
  });

  it('gets one Game by slug and returns it unwrapped', async () => {
    const { client, requests } = respondWith(200, JSON.stringify({ data: game }), {
      'content-type': 'application/json',
    });

    const found = await client.getGame('a b/c');

    expect(found).toEqual(game);
    expect(requests[0]?.url).toBe('http://api.test/v1/games/a%20b%2Fc');
  });

  it('throws a GAME_NOT_FOUND ApiError when the Game does not exist', async () => {
    const { client } = respondWith(
      404,
      JSON.stringify({
        error: { code: 'GAME_NOT_FOUND', message: 'Game not found', requestId: 'req-3' },
      }),
      { 'content-type': 'application/json' },
    );

    const failure = await client.getGame('no-such-game').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status: 404, code: 'GAME_NOT_FOUND', requestId: 'req-3' });
  });

  it('lists the Categories and returns their data and meta', async () => {
    const list = { data: [{ slug: 'puzzle', name: 'Puzzle' }], meta: { nextCursor: null } };
    const { client, requests } = respondWith(200, JSON.stringify(list), {
      'content-type': 'application/json',
    });

    const categories = await client.listCategories();

    expect(categories).toEqual(list);
    expect(requests[0]?.url).toBe('http://api.test/v1/categories');
  });

  it('throws an INTERNAL_ERROR ApiError when the failure has no error envelope', async () => {
    const { client } = respondWith(502, 'Bad Gateway', { 'x-request-id': 'req-2' });

    const failure = await client.listGames().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status: 502, code: 'INTERNAL_ERROR', requestId: 'req-2' });
  });

  it('creates a Challenge link with the Game and line and returns it unwrapped', async () => {
    const created = {
      code: 'abcd2345',
      url: 'http://web.test/c/abcd2345',
      message: 'Play this with me',
    };
    const { client, requests } = respondWith(201, JSON.stringify({ data: created }), {
      'content-type': 'application/json',
    });

    expect(
      await client.createChallenge({ gameSlug: 'master-chess', messageKey: 'play-with-me' }),
    ).toEqual(created);
    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.url).toBe('http://api.test/v1/challenges');
    expect(await requests[0]?.json()).toEqual({
      gameSlug: 'master-chess',
      messageKey: 'play-with-me',
    });
  });

  it('lists the preset lines unwrapped', async () => {
    const lines = [{ key: 'play-with-me', text: 'Play this with me' }];
    const { client, requests } = respondWith(200, JSON.stringify({ data: lines }), {
      'content-type': 'application/json',
    });

    expect(await client.listChallengeLines()).toEqual(lines);
    expect(requests[0]?.url).toBe('http://api.test/v1/challenges/lines');
  });

  it('gets a Challenge link by code and returns it unwrapped', async () => {
    const challenge = {
      code: 'abcd2345',
      gameSlug: 'master-chess',
      messageKey: 'play-with-me',
      message: 'Play this with me',
    };
    const { client, requests } = respondWith(200, JSON.stringify({ data: challenge }), {
      'content-type': 'application/json',
    });

    expect(await client.getChallenge('abcd2345')).toEqual(challenge);
    expect(requests[0]?.url).toBe('http://api.test/v1/challenges/abcd2345');
  });

  it('counts an open of a Challenge link and throws CHALLENGE_NOT_FOUND for an unknown one', async () => {
    const counted = respondWith(204, '');
    await counted.client.countChallengeOpen('abcd2345');
    expect(counted.requests[0]?.method).toBe('POST');
    expect(counted.requests[0]?.url).toBe('http://api.test/v1/challenges/abcd2345/opens');

    const unknown = respondWith(
      404,
      JSON.stringify({ error: { code: 'CHALLENGE_NOT_FOUND', message: 'x', requestId: 'req-4' } }),
      { 'content-type': 'application/json' },
    );
    const failure = await unknown.client.countChallengeOpen('zzzz2345').catch((e: unknown) => e);
    expect(failure).toMatchObject({ status: 404, code: 'CHALLENGE_NOT_FOUND' });
  });

  it('asks for an email link with an empty 202 and throws RATE_LIMITED when refused', async () => {
    const accepted = respondWith(202, '');
    await accepted.client.requestEmailLink({ email: 'sam@example.com', ageConfirmed: true });
    expect(accepted.requests[0]?.url).toBe('http://api.test/v1/auth/email-link');
    expect(await accepted.requests[0]?.json()).toEqual({
      email: 'sam@example.com',
      ageConfirmed: true,
    });

    const limited = respondWith(
      429,
      JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x', requestId: 'req-5' } }),
      { 'content-type': 'application/json' },
    );
    const failure = await limited.client
      .requestEmailLink({ email: 'sam@example.com' })
      .catch((e: unknown) => e);
    expect(failure).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('reads the signed-in Account and throws NOT_SIGNED_IN for a Guest', async () => {
    const signedIn = respondWith(200, JSON.stringify({ data: { email: 'sam@example.com' } }), {
      'content-type': 'application/json',
    });
    expect(await signedIn.client.getMe()).toEqual({ email: 'sam@example.com' });

    const guest = respondWith(
      401,
      JSON.stringify({ error: { code: 'NOT_SIGNED_IN', message: 'x', requestId: 'req-6' } }),
      { 'content-type': 'application/json' },
    );
    expect(await guest.client.getMe().catch((e: unknown) => e)).toMatchObject({
      status: 401,
      code: 'NOT_SIGNED_IN',
    });
  });
  it('signs out everywhere and deletes the Account, throwing NOT_SIGNED_IN for a Guest', async () => {
    const everywhere = respondWith(204, '');
    await everywhere.client.signOutEverywhere();
    expect(everywhere.requests[0]?.method).toBe('POST');
    expect(everywhere.requests[0]?.url).toBe('http://api.test/v1/auth/sign-out-everywhere');

    const deleted = respondWith(204, '');
    await deleted.client.deleteAccount('account-1');
    expect(deleted.requests[0]?.method).toBe('DELETE');
    expect(deleted.requests[0]?.url).toBe('http://api.test/v1/me?accountId=account-1');

    const guest = respondWith(
      401,
      JSON.stringify({ error: { code: 'NOT_SIGNED_IN', message: 'x', requestId: 'req-7' } }),
      { 'content-type': 'application/json' },
    );
    expect(await guest.client.deleteAccount('account-1').catch((e: unknown) => e)).toMatchObject({
      status: 401,
      code: 'NOT_SIGNED_IN',
    });
  });

  it('reads the Library and saves or removes a Favorite by slug', async () => {
    const tile = {
      slug: 'golf-orbit',
      title: 'Golf Orbit',
      thumbnailUrl: 'https://img.test/g.png',
    };
    const read = respondWith(
      200,
      JSON.stringify({ data: { favorites: [tile], recentlyPlayed: [tile] } }),
      { 'content-type': 'application/json' },
    );
    expect(await read.client.getLibrary()).toEqual({ favorites: [tile], recentlyPlayed: [tile] });
    expect(read.requests[0]?.url).toBe('http://api.test/v1/library');

    const saved = respondWith(204, '');
    await saved.client.addFavorite('golf-orbit');
    expect(saved.requests[0]?.method).toBe('PUT');
    expect(saved.requests[0]?.url).toBe('http://api.test/v1/library/favorites/golf-orbit');

    const removed = respondWith(204, '');
    await removed.client.removeFavorite('golf-orbit');
    expect(removed.requests[0]?.method).toBe('DELETE');
    expect(removed.requests[0]?.url).toBe('http://api.test/v1/library/favorites/golf-orbit');

    const guest = respondWith(
      401,
      JSON.stringify({ error: { code: 'NOT_SIGNED_IN', message: 'x', requestId: 'req-7' } }),
      { 'content-type': 'application/json' },
    );
    const failure = await guest.client.addFavorite('golf-orbit').catch((e: unknown) => e);
    expect(failure).toMatchObject({ status: 401, code: 'NOT_SIGNED_IN' });
  });
  it('marks a Game played and merges the device list into the Library', async () => {
    const played = respondWith(204, '');
    await played.client.markPlayed('golf-orbit');
    expect(played.requests[0]?.method).toBe('PUT');
    expect(played.requests[0]?.url).toBe('http://api.test/v1/library/history/golf-orbit');

    const library = { favorites: [], recentlyPlayed: [] };
    const merged = respondWith(200, JSON.stringify({ data: library }), {
      'content-type': 'application/json',
    });
    expect(await merged.client.mergeLibrary({ recentlyPlayed: ['golf-orbit'] })).toEqual(library);
    expect(merged.requests[0]?.method).toBe('POST');
    expect(merged.requests[0]?.url).toBe('http://api.test/v1/library/merge');
    expect(await merged.requests[0]?.json()).toEqual({ recentlyPlayed: ['golf-orbit'] });
  });

  it("rates a Game, takes the Rating back and reads the Account's own Ratings", async () => {
    const liked = respondWith(204, '');
    await liked.client.rateGame('golf-orbit', 1);
    expect(liked.requests[0]?.method).toBe('PUT');
    expect(liked.requests[0]?.url).toBe('http://api.test/v1/ratings/golf-orbit');
    expect(await liked.requests[0]?.json()).toEqual({ value: 1 });

    const removed = respondWith(204, '');
    await removed.client.unrateGame('golf-orbit');
    expect(removed.requests[0]?.method).toBe('DELETE');
    expect(removed.requests[0]?.url).toBe('http://api.test/v1/ratings/golf-orbit');

    const own = [{ slug: 'golf-orbit', value: -1 }];
    const read = respondWith(200, JSON.stringify({ data: own }), {
      'content-type': 'application/json',
    });
    expect(await read.client.getOwnRatings(['golf-orbit', 'master-chess'])).toEqual(own);
    expect(read.requests[0]?.url).toBe(
      'http://api.test/v1/me/ratings?slugs=golf-orbit%2Cmaster-chess',
    );
  });

  it('sends admin two-factor codes and hides Games through the separate admin client', async () => {
    const requests: Request[] = [];
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return new Response(JSON.stringify({ data: { secondFactor: 'verified' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
    expect(await admin.verifySecondFactor('123456')).toEqual({ secondFactor: 'verified' });
    expect(requests[0]?.url).toBe('http://api.test/v1/admin/second-factor/verify');
    expect(await requests[0]?.json()).toEqual({ code: '123456' });

    await admin.hideGame('golf-orbit');
    expect(requests[1]?.method).toBe('POST');
    expect(requests[1]?.url).toBe('http://api.test/v1/admin/games/golf-orbit/hide');

    const text = {
      description: 'Our words',
      howToPlay: null,
      updatedAt: '2026-12-25T10:00:00.000Z',
    };
    await admin.setGameText('golf-orbit', text);
    expect(requests[2]?.method).toBe('PUT');
    expect(requests[2]?.url).toBe('http://api.test/v1/admin/games/golf-orbit/text');
    expect(await requests[2]?.json()).toEqual(text);
  });

  it('reads the reports queue and resolves a Game through the admin client', async () => {
    const requests: Request[] = [];
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return new Response(JSON.stringify({ data: [], meta: { nextCursor: null } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
    expect(await admin.listAdminReports({ cursor: 'next' })).toEqual({
      data: [],
      meta: { nextCursor: null },
    });
    expect(requests[0]?.url).toBe('http://api.test/v1/admin/reports?cursor=next');

    await admin.resolveReports('golf-orbit');
    expect(requests[1]?.method).toBe('POST');
    expect(requests[1]?.url).toBe('http://api.test/v1/admin/games/golf-orbit/reports/resolve');
  });

  it('reads the daily analytics with meta.today through the admin client', async () => {
    const requests: Request[] = [];
    const body = { data: { days: [] }, meta: { today: '2026-12-22' } };
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });

    expect(await admin.getAdminAnalyticsDaily(30)).toEqual(body);
    expect(requests[0]?.url).toBe('http://api.test/v1/admin/analytics/daily?days=30');
  });

  it('reads the reports waiting through the admin client', async () => {
    const requests: Request[] = [];
    const waiting = {
      openGameReports: 2,
      openChatReports: 0,
      oldestGameReportAt: '2026-12-22T10:00:00.000Z',
      oldestChatReportAt: null,
    };
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return new Response(JSON.stringify({ data: waiting }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });

    expect(await admin.getAdminAnalyticsWaiting()).toEqual(waiting);
    expect(requests[0]?.url).toBe('http://api.test/v1/admin/analytics/waiting');
  });

  it('reads the analytics Games through the admin client', async () => {
    const requests: Request[] = [];
    const games = { top: [], fewMinutes: [] };
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return Response.json({ data: games, meta: { nextCursor: null } });
      },
    });

    expect(await admin.getAdminAnalyticsGames(90)).toEqual(games);
    expect(requests[0]?.url).toBe('http://api.test/v1/admin/analytics/games?days=90');
  });

  it('sends the chat report decisions through the admin client and throws on a refusal', async () => {
    const requests: Request[] = [];
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return new Response(null, { status: 204 });
      },
    });

    await admin.dismissChatReports('m1');
    await admin.giveChatStrike('m1');
    await admin.hideChatMessage('c1');
    await admin.setChatAccess('m1', 'remove');
    await admin.clearChatName('m1');

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST http://api.test/v1/admin/chat-reports/m1/dismiss',
      'POST http://api.test/v1/admin/chat-reports/m1/strike',
      'POST http://api.test/v1/admin/chat-messages/c1/hide',
      'POST http://api.test/v1/admin/accounts/m1/chat-access',
      'DELETE http://api.test/v1/admin/accounts/m1/chat-name',
    ]);
    expect(await requests[3]?.json()).toEqual({ action: 'remove' });

    const refused = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async () =>
        Response.json(
          { error: { code: 'NOT_FOUND', message: 'x', requestId: 'req-1' } },
          { status: 404 },
        ),
    });
    await expect(refused.clearChatName('m1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('marks and unmarks a Same-screen 2-player Game through the admin client', async () => {
    const requests: Request[] = [];
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return Response.json({ data: { slug: 'golf-orbit' } });
      },
    });

    await admin.markSameScreen('golf-orbit');
    await admin.unmarkSameScreen('golf-orbit');

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST http://api.test/v1/admin/games/golf-orbit/same-screen',
      'DELETE http://api.test/v1/admin/games/golf-orbit/same-screen',
    ]);
  });

  it('approves, turns down and resets a Swipe-feed Game through the admin client', async () => {
    const requests: Request[] = [];
    const admin = createAdminApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        requests.push(request);
        return Response.json({ data: { slug: 'golf-orbit' } });
      },
    });

    await admin.approveSwipeFeed('golf-orbit');
    await admin.turnDownSwipeFeed('golf-orbit');
    await admin.turnDownSwipeFeed('golf-orbit', 'not-fun');
    await admin.resetSwipeFeed('golf-orbit');

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST http://api.test/v1/admin/games/golf-orbit/swipe-feed',
      'DELETE http://api.test/v1/admin/games/golf-orbit/swipe-feed',
      'DELETE http://api.test/v1/admin/games/golf-orbit/swipe-feed?reason=not-fun',
      'POST http://api.test/v1/admin/games/golf-orbit/swipe-feed/reset',
    ]);
  });

  it('sends a report and throws RATE_LIMITED when it is refused', async () => {
    const sent = respondWith(202, '');
    await sent.client.createReport({ gameSlug: 'master-chess', reason: 'not-loading' });
    expect(sent.requests[0]?.method).toBe('POST');
    expect(sent.requests[0]?.url).toBe('http://api.test/v1/reports');
    expect(await sent.requests[0]?.json()).toEqual({
      gameSlug: 'master-chess',
      reason: 'not-loading',
    });

    const limited = respondWith(
      429,
      JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x', requestId: 'req-5' } }),
      { 'content-type': 'application/json' },
    );
    const failure = await limited.client
      .createReport({ gameSlug: 'master-chess', reason: 'stuck' })
      .catch((e: unknown) => e);
    expect(failure).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('lists the report reasons unwrapped', async () => {
    const reasons = [{ key: 'stuck', text: 'It freezes or gets stuck' }];
    const { client, requests } = respondWith(200, JSON.stringify({ data: reasons }), {
      'content-type': 'application/json',
    });

    expect(await client.listReportReasons()).toEqual(reasons);
    expect(requests[0]?.url).toBe('http://api.test/v1/reports/reasons');
  });
});
