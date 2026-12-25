import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyMigrations,
  createPrismaClient,
  listIndexableGamesLikePages,
  type PrismaClient,
} from '../src/index.js';

const catalogSize = 8_000;

describe('listIndexableGamesLikePages on a full-size Catalog', () => {
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:18-alpine').start();
    applyMigrations(postgres.getConnectionUri());
    prisma = createPrismaClient(postgres.getConnectionUri());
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
    expect(pages.map(({ slug }) => slug)).toEqual(
      Array.from({ length: 25 }, (_, index) => `game-${String(index + 1).padStart(5, '0')}`),
    );
  });

  it('checks a batch of changed Games as fast when Postgres last analyzed the Games while none was active', async () => {
    await prisma.$executeRaw`ALTER TABLE games SET (autovacuum_enabled = false)`;
    await prisma.$executeRaw`UPDATE games SET status = 'hidden', hidden_reason = 'manual'`;
    await prisma.$executeRaw`ANALYZE games`;
    await prisma.$executeRaw`UPDATE games SET status = 'active', hidden_reason = NULL`;
    const changed = await prisma.game.findMany({
      select: { id: true },
      orderBy: { slug: 'asc' },
      take: 50,
    });
    const startedAt = performance.now();

    const pages = await listIndexableGamesLikePages(prisma, {
      gameIds: changed.map(({ id }) => id),
      limit: changed.length,
    });

    expect(performance.now() - startedAt).toBeLessThan(1_000);
    expect(pages).toHaveLength(changed.length);
  }, 60_000);
});
