import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyMigrations,
  createPrismaClient,
  indexableMatchCount,
  listIndexableGamesLikePages,
  type PrismaClient,
  rankSimilarGames,
} from '../src/index.js';

const catalogSize = 8_000;

const slugs = (from: number, to: number) =>
  Array.from(
    { length: to - from + 1 },
    (_, index) => `game-${String(from + index).padStart(5, '0')}`,
  );

async function startDatabase() {
  const postgres = await new PostgreSqlContainer('postgres:18-alpine').start();
  applyMigrations(postgres.getConnectionUri());
  return { postgres, prisma: createPrismaClient(postgres.getConnectionUri()) };
}

async function seedGamesAnalyzedWhileHidden(prisma: PrismaClient, count: number) {
  await prisma.$executeRaw`ALTER TABLE games SET (autovacuum_enabled = false)`;
  await prisma.$executeRaw`ALTER TABLE game_categories SET (autovacuum_enabled = false)`;
  await prisma.$executeRaw`ALTER TABLE game_tags SET (autovacuum_enabled = false)`;
  const feed = await prisma.feed.create({ data: { name: 'test-feed' } });
  const category = await prisma.category.create({ data: { slug: 'puzzle', name: 'Puzzle' } });
  const tag = await prisma.tag.create({ data: { slug: 'golf', name: 'golf' } });
  await prisma.$executeRaw`
    INSERT INTO games (feed_id, feed_game_id, slug, title, embed_url, thumbnail_url, published_at, status, hidden_reason)
    SELECT ${feed.id}::uuid, 'g' || i, 'game-' || lpad(i::text, 5, '0'), 'Game ' || i,
      'https://example.com/' || i, 'https://example.com/' || i || '.png', now(), 'hidden', 'manual'
    FROM generate_series(1, ${count}::int) i`;
  await prisma.$executeRaw`ANALYZE games`;
  await prisma.$executeRaw`UPDATE games SET status = 'active', hidden_reason = NULL`;
  await prisma.$executeRaw`
    INSERT INTO game_categories (game_id, category_id) SELECT id, ${category.id}::uuid FROM games`;
  await prisma.$executeRaw`
    INSERT INTO game_tags (game_id, tag_id) SELECT id, ${tag.id}::uuid FROM games`;
}

describe('listIndexableGamesLikePages on a full-size Catalog', () => {
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    ({ postgres, prisma } = await startDatabase());
    const feed = await prisma.feed.create({ data: { name: 'test-feed' } });
    await prisma.$executeRaw`
      INSERT INTO categories (slug, name, updated_at)
      SELECT 'category-' || i, 'Category ' || i, now() FROM generate_series(1, 25) i`;
    await prisma.$executeRaw`
      INSERT INTO tags (slug, name) SELECT 'tag-' || i, 'Tag ' || i FROM generate_series(1, 300) i`;
    await prisma.$executeRaw`
      INSERT INTO games (feed_id, feed_game_id, slug, title, embed_url, thumbnail_url, published_at)
      SELECT ${feed.id}::uuid, 'g' || i, 'game-' || lpad(i::text, 5, '0'), 'Game ' || i,
        'https://example.com/' || i, 'https://example.com/' || i || '.png', now()
      FROM generate_series(1, ${catalogSize}::int) i`;
    await prisma.$executeRaw`
      INSERT INTO game_categories (game_id, category_id)
      SELECT g.id, c.id FROM games g
      JOIN LATERAL (SELECT id FROM categories ORDER BY hashtext(g.slug || slug) LIMIT 2) c ON true`;
    await prisma.$executeRaw`
      INSERT INTO game_tags (game_id, tag_id)
      SELECT g.id, t.id FROM games g
      JOIN LATERAL (SELECT id FROM tags ORDER BY hashtext(g.slug || slug) LIMIT 5) t ON true`;
    await prisma.$executeRaw`ANALYZE`;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  it('answers one sitemap page in well under a second instead of pairing up the whole Catalog', async () => {
    const startedAt = performance.now();

    const pages = await listIndexableGamesLikePages(prisma, { limit: 25 });

    expect(performance.now() - startedAt).toBeLessThan(1_000);
    expect(pages.map(({ slug }) => slug)).toEqual(slugs(1, 25));
  });
});

describe('listIndexableGamesLikePages when Postgres last analyzed the Games while none was active', () => {
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    ({ postgres, prisma } = await startDatabase());
    await seedGamesAnalyzedWhileHidden(prisma, 1_001);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  it('checks a batch of changed Games in under a second', async () => {
    const changed = await prisma.game.findMany({ select: { id: true }, take: 200 });
    const startedAt = performance.now();

    const pages = await listIndexableGamesLikePages(prisma, {
      gameIds: changed.map(({ id }) => id),
      limit: changed.length,
    });

    expect(performance.now() - startedAt).toBeLessThan(1_000);
    expect(pages).toHaveLength(changed.length);
  }, 60_000);
});

describe('listIndexableGamesLikePages for the sitemap of a full-size Catalog when Postgres last analyzed the Games while none was active', () => {
  const pageSize = 201;
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    ({ postgres, prisma } = await startDatabase());
    await seedGamesAnalyzedWhileHidden(prisma, catalogSize);
    await prisma.$executeRaw`
      UPDATE games SET status = 'hidden', hidden_reason = 'manual' WHERE slug = 'game-00002'`;
    await prisma.$executeRaw`
      DELETE FROM game_tags WHERE game_id = (SELECT id FROM games WHERE slug = 'game-00004')`;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  it.each([
    {
      page: 'first page, without the Hidden Game and the Game with no Close match',
      afterSlug: undefined,
      expected: ['game-00001', 'game-00003', ...slugs(5, pageSize + 2)],
    },
    {
      page: 'page after a cursor',
      afterSlug: 'game-04000',
      expected: slugs(4_001, 4_000 + pageSize),
    },
    { page: 'last page', afterSlug: 'game-07990', expected: slugs(7_991, catalogSize) },
  ])(
    'answers the $page in under two seconds',
    async ({ afterSlug, expected }) => {
      const startedAt = performance.now();

      const pages = await listIndexableGamesLikePages(prisma, { afterSlug, limit: pageSize });

      expect(pages.map(({ slug }) => slug)).toEqual(expected);
      expect(performance.now() - startedAt).toBeLessThan(2_000);
    },
    60_000,
  );
});

describe('listIndexableGamesLikePages for the sitemap of a full-size Catalog where few Games have 8 Close matches', () => {
  const golfGames = slugs(1, catalogSize).filter((_, index) => index % 880 === 0);
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    ({ postgres, prisma } = await startDatabase());
    await seedGamesAnalyzedWhileHidden(prisma, catalogSize);
    await prisma.$executeRaw`
      DELETE FROM game_tags WHERE game_id IN (SELECT id FROM games WHERE slug <> ALL(${golfGames}))`;
    await prisma.$executeRaw`
      INSERT INTO tags (slug, name)
      SELECT 'group-' || i, 'Group ' || i FROM generate_series(0, ${catalogSize}::int / 8) i`;
    await prisma.$executeRaw`
      INSERT INTO game_tags (game_id, tag_id)
      SELECT g.id, t.id FROM games g
      JOIN tags t ON t.slug = 'group-' || (substr(g.slug, 6)::int - 1) / 8
      WHERE g.slug <> ALL(${golfGames})`;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  it.each([
    { statistics: 'stale', afterSlug: undefined, expected: golfGames },
    { statistics: 'stale', afterSlug: golfGames[0], expected: golfGames.slice(1) },
    { statistics: 'fresh', afterSlug: undefined, expected: golfGames },
  ])(
    'checks every Game after $afterSlug in under two seconds with $statistics statistics',
    async ({ statistics, afterSlug, expected }) => {
      if (statistics === 'fresh') await prisma.$executeRaw`ANALYZE`;
      const startedAt = performance.now();

      const pages = await listIndexableGamesLikePages(prisma, { afterSlug, limit: 201 });

      expect(pages.map(({ slug }) => slug)).toEqual(expected);
      expect(performance.now() - startedAt).toBeLessThan(2_000);
    },
    60_000,
  );
});

describe('listIndexableGamesLikePages on Games with none to 2 Categories and none to 6 Tags', () => {
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    ({ postgres, prisma } = await startDatabase());
    const feed = await prisma.feed.create({ data: { name: 'test-feed' } });
    await prisma.$executeRaw`
      INSERT INTO categories (slug, name, updated_at)
      SELECT 'category-' || i, 'Category ' || i, now() FROM generate_series(1, 12) i`;
    await prisma.$executeRaw`
      INSERT INTO tags (slug, name) SELECT 'tag-' || i, 'Tag ' || i FROM generate_series(1, 20) i`;
    await prisma.$executeRaw`
      INSERT INTO games (feed_id, feed_game_id, slug, title, embed_url, thumbnail_url, published_at)
      SELECT ${feed.id}::uuid, 'g' || i, 'game-' || lpad(i::text, 5, '0'), 'Game ' || i,
        'https://example.com/' || i, 'https://example.com/' || i || '.png', now()
      FROM generate_series(1, 300) i`;
    await prisma.$executeRaw`
      INSERT INTO game_categories (game_id, category_id)
      SELECT g.id, c.id FROM games g
      JOIN LATERAL (
        SELECT id FROM categories ORDER BY hashtext(g.slug || slug) LIMIT substr(g.slug, 6)::int % 3) c ON true`;
    await prisma.$executeRaw`
      INSERT INTO game_tags (game_id, tag_id)
      SELECT g.id, t.id FROM games g
      JOIN LATERAL (
        SELECT id FROM tags ORDER BY hashtext(g.slug || slug) LIMIT substr(g.slug, 6)::int % 7) t ON true`;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  it('lists exactly the Games that rankSimilarGames gives 8 or more Close matches', async () => {
    const games = await prisma.game.findMany({
      select: { id: true, slug: true },
      orderBy: { slug: 'asc' },
    });
    const expected = [];
    for (const { id, slug } of games) {
      const { matchCount } = await rankSimilarGames(prisma, id, {
        limit: 1,
        playWindow: { days: 7, minimumPlays: 10 },
      });
      if (matchCount >= indexableMatchCount) expected.push(slug);
    }

    const pages = await listIndexableGamesLikePages(prisma, { limit: games.length });

    expect(pages.map(({ slug }) => slug)).toEqual(expected);
    expect(expected.length).toBeGreaterThan(0);
    expect(expected.length).toBeLessThan(games.length);
  }, 60_000);
});
