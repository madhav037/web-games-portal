import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve('apps/api/package.json'));
const { Client } = require('pg');

const slugs = ['tile-valley', 'sudoku-online', 'find-the-frog-hidden-objects'];
const fakePreviewVideo = {
  slug: 'sudoku-online',
  url: 'https://videos.playgama.com/ci-fake/sudoku-online.mp4',
};

const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const { rowCount } = await db.query(
  'update games set swipe_feed_approved = true where slug = any($1::text[])',
  [slugs],
);
await db.query('update games set preview_video_url = $1 where slug = $2', [
  fakePreviewVideo.url,
  fakePreviewVideo.slug,
]);
await db.end();
if (rowCount !== slugs.length)
  throw new Error(`Approved ${rowCount} of ${slugs.length} sample Games for the swipe feed`);
console.log(
  `Approved ${slugs.join(', ')} for the swipe feed; ${fakePreviewVideo.slug} has a fake preview video`,
);
