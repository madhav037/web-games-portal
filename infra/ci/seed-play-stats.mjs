import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve('apps/api/package.json'));
const { Client } = require('pg');
const { Redis } = require('ioredis');

const databaseUrl = process.env.DATABASE_URL;
const redisUrl = process.env.REDIS_URL;
if (!databaseUrl || !redisUrl) throw new Error('Set DATABASE_URL and REDIS_URL');

const dayMs = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * dayMs).toISOString().slice(0, 10);
const rankedPerRow = 6;

const db = new Client({ connectionString: databaseUrl });
await db.connect();
const { rows: feeds } = await db.query(
  `insert into feeds (name) values ('ci-seed')
   on conflict (name) do update set name = excluded.name returning id`,
);
const seedFeedId = feeds[0].id;
await db.query(
  `insert into games (feed_id, feed_game_id, slug, title, embed_url, thumbnail_url,
     square_thumbnail_url, plays_on_phone, plays_on_pc, published_at)
   select $1, copy.suffix || '-' || g.feed_game_id, g.slug || '-' || copy.suffix,
     g.title || ' ' || copy.label, g.embed_url, g.thumbnail_url, g.square_thumbnail_url,
     g.plays_on_phone, g.plays_on_pc, now() - interval '60 days'
   from games g cross join (values ('classic', 'Classic'), ('deluxe', 'Deluxe')) copy (suffix, label)
   where g.feed_id <> $1 and g.status = 'active'
   on conflict (slug) do nothing`,
  [seedFeedId],
);
for (const [table, linked] of [
  ['game_categories', 'category_id'],
  ['game_tags', 'tag_id'],
]) {
  await db.query(
    `insert into ${table} (game_id, ${linked})
     select copy.id, original.${linked}
     from games copy
     join games g on copy.slug in (g.slug || '-classic', g.slug || '-deluxe')
     join ${table} original on original.game_id = g.id
     where copy.feed_id = $1 and g.feed_id <> $1
     on conflict do nothing`,
    [seedFeedId],
  );
}
const { rows: games } = await db.query(
  `select id, feed_id = $1 as copy from games where status = 'active' order by slug`,
  [seedFeedId],
);
const originals = games.filter((game) => !game.copy);
const copies = games.filter((game) => game.copy);
if (copies.length < 2 * rankedPerRow) throw new Error(`Only ${copies.length} copied Games`);

const stats = [
  ...originals.map(({ id }, index) => [id, daysAgo(1), 500 + index, 5000 + index]),
  ...copies
    .slice(0, rankedPerRow)
    .map(({ id }, index) => [id, daysAgo(1), 30 + index * 7, 20 + index]),
  ...copies
    .slice(rankedPerRow, 2 * rankedPerRow)
    .map(({ id }, index) => [id, daysAgo(4), 15 + index * 3, 10_000 + index * 10]),
];
for (const row of stats) {
  await db.query(
    `insert into game_stats_daily (game_id, date, plays, minutes) values ($1, $2, $3, $4)
     on conflict (game_id, date) do update set plays = excluded.plays, minutes = excluded.minutes`,
    row,
  );
}
await db.end();

const redis = new Redis(redisUrl);
const cached = await redis.keys('rankings:*');
if (cached.length > 0) await redis.del(...cached);
redis.disconnect();

console.log(`Seeded play stats for ${stats.length} Games`);
