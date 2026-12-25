import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { it } from 'vitest';
import {
  applyMigrations,
  createPrismaClient,
  listIndexableGamesLikePages,
  Prisma,
  type PrismaClient,
} from '../src/index.js';

const size = 8_000;
const say = (line: string) => process.stdout.write(`[DEBUG-475] ${line}\n`);

const grouped = Prisma.sql`
  select shared.other_id from (
    select b.game_id as other_id, 3 as w
    from game_categories a join game_categories b on b.category_id = a.category_id
    where a.game_id = g.id and b.game_id <> g.id
    union all
    select b.game_id, 1
    from game_tags a join game_tags b on b.tag_id = a.tag_id
    where a.game_id = g.id and b.game_id <> g.id) shared
  group by shared.other_id having sum(w) >= 4`;

const lazy = Prisma.sql`
  select b.game_id as other_id
  from game_categories a join game_categories b on b.category_id = a.category_id
  where a.game_id = g.id and b.game_id <> g.id
    and not exists (
      select 1 from game_categories c join game_categories d on d.category_id = c.category_id
      where c.game_id = g.id and d.game_id = b.game_id and c.category_id < a.category_id)
    and (exists (
        select 1 from game_categories c join game_categories d on d.category_id = c.category_id
        where c.game_id = g.id and d.game_id = b.game_id and c.category_id > a.category_id)
      or exists (
        select 1 from game_tags c join game_tags d on d.tag_id = c.tag_id
        where c.game_id = g.id and d.game_id = b.game_id))
  union all
  select b.game_id
  from game_tags a join game_tags b on b.tag_id = a.tag_id
  where a.game_id = g.id and b.game_id <> g.id
    and not exists (
      select 1 from game_categories c join game_categories d on d.category_id = c.category_id
      where c.game_id = g.id and d.game_id = b.game_id)
  group by b.game_id having count(*) >= 4`;

const page = (inner: Prisma.Sql, limit: number, ids?: string[]) => Prisma.sql`
  select g.id, g.slug, g.updated_at from (
    select id, slug, updated_at from games
    where status = 'active' ${ids ? Prisma.sql`and id = any(${ids}::uuid[])` : Prisma.empty}
    order by slug offset 0) g
  where (select count(*) from (
      select 1 from (${inner}) scored
      where (select other.status from games other where other.id = scored.other_id) = 'active'
      limit 8) close_matches) >= 8
  order by g.slug limit ${limit}`;

async function timed(label: string, run: () => Promise<unknown[]>) {
  const startedAt = performance.now();
  const outcome = await run().then(
    (rows) => `${rows.length} rows`,
    (error: unknown) => String(error).slice(-150),
  );
  say(`${label}: ${Math.round(performance.now() - startedAt)} ms, ${outcome}`);
}

const seeds = {
  shared: { categories: 1, tags: 1, perCategory: 1, perTag: 1 },
  spread: { categories: 25, tags: 300, perCategory: 2, perTag: 5 },
  thin: { categories: 1, tags: size, perCategory: 1, perTag: 0 },
};

it.each(
  Object.entries(seeds).flatMap(([shape, seed]) =>
    ['stale', 'fresh'].map((stats) => ({ shape, seed, stats })),
  ),
)(
  '[DEBUG-475] $shape $stats',
  async ({ shape, seed, stats }) => {
    const postgres = await new PostgreSqlContainer('postgres:18-alpine').start();
    applyMigrations(postgres.getConnectionUri());
    const prisma = createPrismaClient(
      `${postgres.getConnectionUri()}?options=${encodeURIComponent('-c statement_timeout=60000')}`,
    );
    for (const table of ['games', 'game_categories', 'game_tags'])
      await prisma.$executeRawUnsafe(`ALTER TABLE ${table} SET (autovacuum_enabled = false)`);
    const feed = await prisma.feed.create({ data: { name: 'test-feed' } });
    await prisma.$executeRaw`INSERT INTO categories (slug, name, updated_at) SELECT 'c' || i, 'C' || i, now() FROM generate_series(1, ${seed.categories}::int) i`;
    await prisma.$executeRaw`INSERT INTO tags (slug, name) SELECT 't' || i, 'T' || i FROM generate_series(1, ${seed.tags}::int) i`;
    await prisma.$executeRaw`
      INSERT INTO games (feed_id, feed_game_id, slug, title, embed_url, thumbnail_url, published_at, status, hidden_reason)
      SELECT ${feed.id}::uuid, 'g' || i, 'game-' || lpad(i::text, 5, '0'), 'Game ' || i,
        'https://example.com/' || i, 'https://example.com/' || i || '.png', now(), 'hidden', 'manual'
      FROM generate_series(1, ${size}::int) i`;
    await prisma.$executeRaw`ANALYZE games`;
    await prisma.$executeRaw`UPDATE games SET status = 'active', hidden_reason = NULL`;
    await prisma.$executeRaw`
      INSERT INTO game_categories (game_id, category_id) SELECT g.id, c.id FROM games g
      JOIN LATERAL (SELECT id FROM categories ORDER BY hashtext(g.slug || slug) LIMIT ${seed.perCategory}::int) c ON true`;
    if (seed.perTag > 0)
      await prisma.$executeRaw`
        INSERT INTO game_tags (game_id, tag_id) SELECT g.id, t.id FROM games g
        JOIN LATERAL (SELECT id FROM tags ORDER BY hashtext(g.slug || slug) LIMIT ${seed.perTag}::int) t ON true`;
    if (stats === 'fresh') await prisma.$executeRaw`ANALYZE`;
    const ids = (await prisma.game.findMany({ select: { id: true }, take: 500 })).map(
      ({ id }) => id,
    );
    say(`state: ${shape} ${stats}`);
    const explaining = {
      $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) =>
        prisma.$queryRaw(
          Prisma.sql(
            [`EXPLAIN (ANALYZE, BUFFERS) ${strings[0] ?? ''}`, ...strings.slice(1)],
            ...values,
          ),
        ),
    } as unknown as PrismaClient;
    const plans: [string, () => Promise<unknown[]>][] = [
      ['current', () => listIndexableGamesLikePages(explaining, { limit: 501 })],
      ['grouped', () => prisma.$queryRaw`EXPLAIN (ANALYZE, BUFFERS) ${page(grouped, 501)}`],
      ['lazy', () => prisma.$queryRaw`EXPLAIN (ANALYZE, BUFFERS) ${page(lazy, 501)}`],
    ];
    await timed('current page', () => listIndexableGamesLikePages(prisma, { limit: 501 }));
    await timed('current batch', () =>
      listIndexableGamesLikePages(prisma, { gameIds: ids, limit: 500 }),
    );
    await timed('current one', () =>
      listIndexableGamesLikePages(prisma, { gameIds: ids.slice(0, 1), limit: 1 }),
    );
    for (const [name, inner] of [
      ['grouped', grouped],
      ['lazy', lazy],
    ] as const) {
      await timed(`${name} page`, () => prisma.$queryRaw(page(inner, 501)));
      await timed(`${name} batch`, () => prisma.$queryRaw(page(inner, 500, ids)));
      await timed(`${name} one`, () => prisma.$queryRaw(page(inner, 1, ids.slice(0, 1))));
    }
    for (const [name, explain] of plans) {
      const rows = await explain().catch((error: unknown) => [
        { 'QUERY PLAN': String(error).slice(-150) },
      ]);
      for (const row of rows as { 'QUERY PLAN': string }[])
        say(`${name} plan: ${row['QUERY PLAN'].slice(0, 180)}`);
    }
    await prisma.$disconnect();
    await postgres.stop();
  },
  600_000,
);
