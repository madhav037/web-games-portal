import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyMigrations,
  createPrismaClient,
  listIndexableGamesLikePages,
  Prisma,
  type PrismaClient,
} from '../src/index.js';

const size = 1001;

describe('[DEBUG-435] plans per statistics state', () => {
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;
  let feedId: string;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:18-alpine').start();
    applyMigrations(postgres.getConnectionUri());
    prisma = createPrismaClient(
      `${postgres.getConnectionUri()}?options=${encodeURIComponent('-c statement_timeout=5000')}`,
    );
    for (const table of ['games', 'game_categories', 'game_tags', 'categories', 'tags']) {
      await prisma.$executeRawUnsafe(`ALTER TABLE ${table} SET (autovacuum_enabled = false)`);
    }
    feedId = (await prisma.feed.create({ data: { name: 'test-feed' } })).id;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  const truncate = () =>
    prisma.$executeRaw`TRUNCATE game_categories, game_tags, categories, tags, games CASCADE`;
  const labels = (count: number) =>
    prisma.$transaction([
      prisma.$executeRaw`INSERT INTO categories (slug, name, updated_at) SELECT 'c' || i, 'C' || i, now() FROM generate_series(1, ${count}::int) i`,
      prisma.$executeRaw`INSERT INTO tags (slug, name) SELECT 't' || i, 'T' || i FROM generate_series(1, ${count}::int) i`,
    ]);
  const games = (from: number, to: number) => prisma.$executeRaw`
    INSERT INTO games (feed_id, feed_game_id, slug, title, description, how_to_play, embed_url, thumbnail_url, published_at)
    SELECT ${feedId}::uuid, i::text, 'game-' || i, 'Game ' || i, 'About Game ' || i, 'Play Game ' || i,
      'https://playgama.com/export/game/game-' || i, 'https://static.playgama.com/game-' || i || '/big.png', now()
    FROM generate_series(${from}::int, ${to}::int) i`;
  const links = (labelCount: number) =>
    prisma.$transaction([
      prisma.$executeRaw`INSERT INTO game_categories (game_id, category_id) SELECT g.id, c.id FROM games g JOIN categories c ON c.slug = 'c' || (1 + g.feed_game_id::int % ${labelCount}::int)`,
      prisma.$executeRaw`INSERT INTO game_tags (game_id, tag_id) SELECT g.id, t.id FROM games g JOIN tags t ON t.slug = 't' || (1 + g.feed_game_id::int % ${labelCount}::int)`,
    ]);
  const analyzeGames = () => prisma.$executeRaw`ANALYZE games`;
  const analyzeLinks = () => prisma.$executeRaw`ANALYZE game_categories, game_tags`;
  const linkStates = ['never', 'rowless pages', 'stale distinct', 'stale shared'] as const;
  const gameStates = ['never', 'rowless pages', 'stale hidden', 'after 3', 'after 500'] as const;
  type LinkState = (typeof linkStates)[number];
  type GameState = (typeof gameStates)[number];

  const seedState = async (linkState: LinkState, gameState: GameState) => {
    if (linkState.startsWith('stale') || gameState === 'stale hidden') {
      await labels(25);
      await games(1, 13);
      await links(linkState === 'stale distinct' ? 13 : 1);
      await prisma.$executeRaw`UPDATE games SET status = 'hidden', hidden_reason = 'manual'`;
      if (linkState.startsWith('stale')) await analyzeLinks();
      if (gameState === 'stale hidden') await analyzeGames();
      await truncate();
    }
    await labels(1);
    if (gameState === 'rowless pages') {
      await games(1, size);
      await prisma.$executeRaw`DELETE FROM games`;
      await analyzeGames();
    }
    const first = gameState === 'after 3' ? 3 : gameState === 'after 500' ? 500 : size;
    await games(1, first);
    if (first < size) {
      await analyzeGames();
      await games(first + 1, size);
    }
    if (linkState === 'rowless pages') {
      await links(1);
      await prisma.$executeRaw`DELETE FROM game_categories`;
      await prisma.$executeRaw`DELETE FROM game_tags`;
      await analyzeLinks();
    }
    await links(1);
  };

  it.each(
    linkStates.flatMap((linkState) =>
      gameStates.map(
        (gameState) =>
          [
            `links ${linkState}, games ${gameState}`,
            () => seedState(linkState, gameState),
          ] as const,
      ),
    ),
  )(
    '%s',
    async (state, seed) => {
      await prisma.$executeRaw`DELETE FROM pg_statistic WHERE starelid IN ('games'::regclass, 'game_categories'::regclass, 'game_tags'::regclass)`;
      await truncate();
      await seed();
      const gameSlugs = Array.from({ length: size }, (_, index) => `game-${index + 1}`);
      const gameIds = (
        await prisma.game.findMany({ select: { id: true }, orderBy: { slug: 'asc' }, take: 500 })
      ).map(({ id }) => id);
      const explaining = {
        $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) =>
          prisma.$queryRaw(
            Prisma.sql([`EXPLAIN ${strings[0] ?? ''}`, ...strings.slice(1)], ...values),
          ),
      } as unknown as PrismaClient;
      const plan = (await listIndexableGamesLikePages(explaining, {
        gameIds,
        limit: 500,
      })) as unknown as { 'QUERY PLAN': string }[];
      const timed = async (run: () => Promise<unknown[]>) => {
        const startedAt = performance.now();
        const outcome = await run().then(
          (rows) => `${rows.length} rows`,
          (error: unknown) => String(error).slice(-120),
        );
        return `${Math.round(performance.now() - startedAt)} ms, ${outcome}`;
      };
      const candidate = (explain: boolean) => prisma.$queryRaw<Record<string, string>[]>`
        ${explain ? Prisma.sql`EXPLAIN` : Prisma.empty}
        select g.id, g.slug from games g
        where g.status = 'active' and g.id = any(${gameIds}::uuid[])
          and (
            select count(*) from (
              select 1 from (
                select shared.other_id from (
                  select b.game_id as other_id, 3 as w
                  from game_categories a join game_categories b on b.category_id = a.category_id
                  where a.game_id = g.id and b.game_id <> g.id
                  union all
                  select b.game_id, 1
                  from game_tags a join game_tags b on b.tag_id = a.tag_id
                  where a.game_id = g.id and b.game_id <> g.id) shared
                group by shared.other_id
                having sum(w) >= 4) scored
              where (select other.status from games other where other.id = scored.other_id) = 'active'
              limit 8) close_matches
          ) >= 8
        order by g.slug limit 500`;
      const where = { games: { some: { game: { slug: { in: gameSlugs } } } } };
      const lines = [
        `state: ${state}`,
        `close matches: ${await timed(() => listIndexableGamesLikePages(prisma, { gameIds, limit: 500 }))}`,
        `candidate: ${await timed(() => candidate(false))}`,
        `categories: ${await timed(() => prisma.category.findMany({ where }))}`,
        `tags: ${await timed(() =>
          prisma.tag.findMany({
            where,
            select: { _count: { select: { games: { where: { game: { status: 'active' } } } } } },
          }),
        )}`,
        ...(await candidate(true)).map(
          (row) =>
            `candidate plan: ${row['QUERY PLAN']?.replace(/'\{[^}]*\}'/g, '<ids>').slice(0, 160)}`,
        ),
        ...plan.map((row) => row['QUERY PLAN'].replace(/'\{[^}]*\}'/g, '<ids>').slice(0, 200)),
      ];
      process.stdout.write(lines.map((line) => `[DEBUG-435] ${line}\n`).join(''));
      expect(plan.length).toBeGreaterThan(0);
    },
    120_000,
  );
});
