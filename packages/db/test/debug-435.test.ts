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
      `${postgres.getConnectionUri()}?options=${encodeURIComponent('-c statement_timeout=12000')}`,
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

  const analyze = () => prisma.$executeRaw`ANALYZE games, game_categories, game_tags`;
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
  const earlier = async (count: number, labelCount: number) => {
    await labels(25);
    await games(1, count);
    if (labelCount > 0) await links(labelCount);
    await analyze();
    await truncate();
  };
  const load = async () => {
    await labels(1);
    await games(1, size);
    await links(1);
  };

  it.each<[string, () => Promise<unknown>]>([
    ['never analyzed', load],
    [
      'analyzed after the load',
      async () => {
        await load();
        await analyze();
      },
    ],
    [
      'analyzed while empty',
      async () => {
        await analyze();
        await load();
      },
    ],
    [
      'analyzed after 3 Games, before the links',
      async () => {
        await labels(1);
        await games(1, 3);
        await analyze();
        await games(4, size);
        await links(1);
      },
    ],
    [
      'analyzed after 500 Games, before the links',
      async () => {
        await labels(1);
        await games(1, 500);
        await analyze();
        await games(501, size);
        await links(1);
      },
    ],
    [
      'analyzed after all Games, before the links',
      async () => {
        await labels(1);
        await games(1, size);
        await analyze();
        await links(1);
      },
    ],
    [
      'only the links analyzed after the load',
      async () => {
        await load();
        await prisma.$executeRaw`ANALYZE game_categories, game_tags`;
      },
    ],
    [
      'analyzed on 11 Games sharing labels, truncated, loaded',
      async () => {
        await earlier(11, 1);
        await load();
      },
    ],
    [
      'analyzed on 13 Games with distinct labels, truncated, loaded',
      async () => {
        await earlier(13, 13);
        await load();
      },
    ],
    [
      'analyzed on 33000 Games without links, truncated, loaded',
      async () => {
        await earlier(33_000, 0);
        await load();
      },
    ],
  ])(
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
      const where = { games: { some: { game: { slug: { in: gameSlugs } } } } };
      const lines = [
        `state: ${state}`,
        `close matches: ${await timed(() => listIndexableGamesLikePages(prisma, { gameIds, limit: 500 }))}`,
        `categories: ${await timed(() => prisma.category.findMany({ where }))}`,
        `tags: ${await timed(() =>
          prisma.tag.findMany({
            where,
            select: { _count: { select: { games: { where: { game: { status: 'active' } } } } } },
          }),
        )}`,
        ...plan.map((row) => row['QUERY PLAN'].replace(/'\{[^}]*\}'/g, '<ids>').slice(0, 200)),
      ];
      process.stdout.write(lines.map((line) => `[DEBUG-435] ${line}\n`).join(''));
      expect(plan.length).toBeGreaterThan(0);
    },
    120_000,
  );
});
