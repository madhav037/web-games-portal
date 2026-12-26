import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { it } from 'vitest';
import { listIndexableGamesLikePages as listOld } from './probe-old.js';
import { applyMigrations, createPrismaClient, listIndexableGamesLikePages } from '../src/index.js';

const n = `(substr(g.slug, 6)::int - 1)`;
const shapes: Record<string, { categories: string; tags: string }> = {
  'one Category of 17, no Tag': { categories: `c.n = ${n} % 17`, tags: 'false' },
  'all in one Category, no Tag': { categories: 'c.n = 0', tags: 'false' },
  'one Category of 17, a Tag on all of Category 0 and 7 of every other': {
    categories: `c.n = ${n} % 17`,
    tags: `t.n = 0 and (${n} % 17 = 0 or ${n} < 119)`,
  },
  'one Category of 17, 10 Tags each shared by the same 7 of a Category': {
    categories: `c.n = ${n} % 17`,
    tags: `t.n in (select k * 100 + ${n} / 17 / 7 from generate_series(0, 9) k)`,
  },
  'two Categories of 17, 5 Tags of 1000': {
    categories: `c.n in (${n} % 17, ${n} / 17 % 17)`,
    tags: `t.n in (select abs(hashtext(g.slug || k)) % 1000 from generate_series(1, 5) k)`,
  },
  'no Category, one Tag on all': { categories: 'false', tags: 't.n = 0' },
};

it('probe', async () => {
  const postgres = await new PostgreSqlContainer('postgres:18-alpine').start();
  applyMigrations(postgres.getConnectionUri());
  const prisma = createPrismaClient(postgres.getConnectionUri(), {
    connectionTimeoutMillis: 10_000,
    query_timeout: 25_000,
  });
  await prisma.$executeRawUnsafe(`ALTER DATABASE test SET statement_timeout = '25s'`);
  const run = (sql: string) => prisma.$executeRawUnsafe(sql);
  for (const table of ['games', 'game_categories', 'game_tags']) {
    await run(`ALTER TABLE ${table} SET (autovacuum_enabled = false)`);
  }
  await run(
    `INSERT INTO categories (slug, name) SELECT 'c-' || i, 'c' FROM generate_series(0, 16) i`,
  );
  await run(`INSERT INTO tags (slug, name) SELECT 't-' || i, 't' FROM generate_series(0, 999) i`);
  const feed = await prisma.feed.create({ data: { name: 'probe' } });
  for (const [shape, { categories, tags }] of Object.entries(shapes)) {
    await run('TRUNCATE games CASCADE');
    await run(`INSERT INTO games (feed_id, feed_game_id, slug, title, embed_url, thumbnail_url, published_at, status, hidden_reason)
      SELECT '${feed.id}', i, 'game-' || lpad(i::text, 5, '0'), 'x', 'https://e.com', 'https://e.com', now(), 'hidden', 'manual' FROM generate_series(1, 8000) i`);
    await run('ANALYZE games');
    await run(`UPDATE games SET status = 'active', hidden_reason = NULL`);
    await run(`INSERT INTO game_categories (game_id, category_id) SELECT g.id, c.id FROM games g
      JOIN (SELECT id, substr(slug, 3)::int n FROM categories) c ON ${categories}`);
    await run(`INSERT INTO game_tags (game_id, tag_id) SELECT g.id, t.id FROM games g
      JOIN (SELECT id, substr(slug, 3)::int n FROM tags) t ON ${tags}`);
    const ids = (await prisma.game.findMany({ select: { id: true }, take: 500 })).map(
      ({ id }) => id,
    );
    for (const statistics of ['none', 'misleading', 'fresh']) {
      if (statistics === 'none') {
        for (const table of ['game_categories', 'game_tags']) {
          await prisma.$queryRawUnsafe(
            `SELECT pg_clear_relation_stats('public', '${table}')::text`,
          );
        }
      }
      if (statistics === 'misleading') {
        await run('CREATE TABLE kept_c AS SELECT * FROM game_categories');
        await run('CREATE TABLE kept_t AS SELECT * FROM game_tags');
        await run('TRUNCATE game_categories, game_tags');
        await run(
          'INSERT INTO game_categories (game_id, category_id) SELECT id, (SELECT min(id::text)::uuid FROM categories) FROM games',
        );
        await run(
          'INSERT INTO game_tags (game_id, tag_id) SELECT id, (SELECT min(id::text)::uuid FROM tags) FROM games',
        );
        await run('ANALYZE game_categories, game_tags');
        await run('TRUNCATE game_categories, game_tags');
        await run('INSERT INTO game_categories SELECT * FROM kept_c');
        await run('INSERT INTO game_tags SELECT * FROM kept_t');
        await run('DROP TABLE kept_c, kept_t');
      }
      if (statistics === 'fresh') await run('ANALYZE');
      for (const [version, list] of Object.entries({
        old: listOld,
        new: listIndexableGamesLikePages,
      })) {
        const time = async (options: Parameters<typeof listIndexableGamesLikePages>[1]) => {
          const startedAt = performance.now();
          const result = await list(prisma, options).then(
            ({ length }) => String(length),
            () => 'timeout',
          );
          return `${Math.round(performance.now() - startedAt)}ms/${result}`;
        };
        console.log(
          `PROBE ${shape} | ${statistics} | ${version} | page ${await time({ limit: 201 })} | batch ${await time({ gameIds: ids, limit: 500 })} | one ${await time({ gameIds: ids.slice(0, 1), limit: 1 })}`,
        );
      }
    }
  }
  await prisma.$disconnect();
  await postgres.stop();
}, 1_500_000);
