import type { PrismaClient } from '@wgp/db';
import playgamaSample from './playgama-sample.json' with { type: 'json' };

interface FeedGame {
  id: string;
  title: string;
  gameURL: string;
  images: string[];
}

export const PLAYGAMA = 'Playgama';

// shortcut: the Playgama Feed reads a committed sample file, spec 3 swaps it for the live catalog
const feedSources: Record<string, readonly FeedGame[]> = { [PLAYGAMA]: playgamaSample };

export async function syncFeed(prisma: PrismaClient, feedName: string): Promise<void> {
  const source = feedSources[feedName];
  if (!source) {
    throw new Error(`No source for Feed "${feedName}"`);
  }
  await prisma.feed.createMany({ data: [{ name: feedName }], skipDuplicates: true });
  const feed = await prisma.feed.findUniqueOrThrow({ where: { name: feedName } });

  for (const entry of source) {
    const fields = { title: entry.title, embedUrl: entry.gameURL, thumbnailUrl: entry.images[0] };
    const existing = await prisma.game.findUnique({
      where: { feedId_feedGameId: { feedId: feed.id, feedGameId: entry.id } },
    });
    if (existing) {
      const changed =
        existing.title !== fields.title ||
        existing.embedUrl !== fields.embedUrl ||
        existing.thumbnailUrl !== fields.thumbnailUrl;
      if (changed) {
        await prisma.game.update({ where: { id: existing.id }, data: fields });
      }
      continue;
    }
    await prisma.game.create({
      data: {
        ...fields,
        feedId: feed.id,
        feedGameId: entry.id,
        slug: await freeSlug(prisma, slugify(entry.title)),
        publishedAt: new Date(),
      },
    });
  }
}

async function freeSlug(prisma: PrismaClient, base: string): Promise<string> {
  const rows = await prisma.game.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const taken = new Set(rows.map((row) => row.slug));
  let slug = base;
  for (let suffix = 2; taken.has(slug); suffix++) {
    slug = `${base}-${suffix}`;
  }
  return slug;
}

function slugify(title: string): string {
  return (
    title
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'game'
  );
}
