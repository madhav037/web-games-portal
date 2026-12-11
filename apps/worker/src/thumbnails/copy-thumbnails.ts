import { Logger } from '@nestjs/common';
import { type PrismaClient, shareImageFile, thumbnailFile, thumbnailKey } from '@wgp/db';
import type { Env } from '../common/env.js';
import { inBatches } from '../common/in-batches.js';
import { withOrigin } from '../common/with-origin.js';
import { GAMEPIX } from '../feed-sync/gamepix-source.js';
import { PLAYGAMA } from '../feed-sync/playgama-source.js';
import type { ObjectStorage } from './object-storage.js';
import { type ResizedWidths, resizeThumbnail, resizeWidths } from './resize-thumbnail.js';

const immutable = 'public, max-age=31536000, immutable';
const downloadTimeoutMs = 20_000;

const logger = new Logger('Thumbnails');

type Outcome = 'copied' | 'skipped' | 'failed';

interface CopiedGame {
  id: string;
  slug: string;
  thumbnailUrl: string;
  thumbnailKey: string | null;
  squareThumbnailUrl: string | null;
  squareThumbnailKey: string | null;
}

type Art = 'wide' | 'square';

export function imageOriginOverride(env: Env, feedName: string): string | undefined {
  const overrides: Partial<Record<string, string>> = {
    [PLAYGAMA]: env.PLAYGAMA_GAME_ORIGIN,
    [GAMEPIX]: env.GAMEPIX_GAME_ORIGIN,
  };
  return overrides[feedName] || undefined;
}

async function download(href: string, origin: string | undefined): Promise<Uint8Array> {
  const response = await fetch(origin ? withOrigin(href, origin) : href, {
    signal: AbortSignal.timeout(downloadTimeoutMs),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Feed image answered HTTP ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function resize(
  storage: ObjectStorage,
  key: string,
  source: Uint8Array,
  art: Art,
): Promise<ResizedWidths> {
  if (art === 'square') return resizeWidths(source);
  const { widths, share } = await resizeThumbnail(source);
  await storage.put(shareImageFile(key), share, {
    contentType: 'image/jpeg',
    cacheControl: immutable,
  });
  return widths;
}

async function upload(
  storage: ObjectStorage,
  key: string,
  source: Uint8Array,
  art: Art,
): Promise<void> {
  for (const { width, body } of await resize(storage, key, source, art)) {
    await storage.put(thumbnailFile(key, width), body, {
      contentType: 'image/webp',
      cacheControl: immutable,
    });
  }
}

async function copyArt(
  prisma: PrismaClient,
  storage: ObjectStorage,
  game: CopiedGame,
  art: Art,
  sourceUrl: string,
  imageOrigin: string | undefined,
): Promise<{ uploaded: boolean; keyed: boolean }> {
  const key = thumbnailKey(game.slug, sourceUrl);
  const stored = await storage.head(thumbnailFile(key, 1280));
  if (!stored) {
    await upload(storage, key, await download(sourceUrl, imageOrigin), art);
  }
  const { count } = await prisma.game.updateMany({
    where:
      art === 'wide'
        ? { id: game.id, thumbnailUrl: sourceUrl }
        : { id: game.id, squareThumbnailUrl: sourceUrl },
    data: art === 'wide' ? { thumbnailKey: key } : { squareThumbnailKey: key },
  });
  return { uploaded: !stored, keyed: count > 0 };
}

async function copyGame(
  prisma: PrismaClient,
  storage: ObjectStorage,
  game: CopiedGame,
  imageOrigin: string | undefined,
): Promise<{ outcome: Outcome; keyed: boolean }> {
  const missing: [Art, string][] = [];
  if (game.thumbnailKey === null) missing.push(['wide', game.thumbnailUrl]);
  if (game.squareThumbnailUrl !== null && game.squareThumbnailKey === null) {
    missing.push(['square', game.squareThumbnailUrl]);
  }
  let uploaded = false;
  let keyed = false;
  for (const [art, sourceUrl] of missing) {
    const copy = await copyArt(prisma, storage, game, art, sourceUrl, imageOrigin);
    uploaded ||= copy.uploaded;
    keyed ||= copy.keyed;
  }
  return { outcome: uploaded ? 'copied' : 'skipped', keyed };
}

export async function copyThumbnails(
  prisma: PrismaClient,
  storage: ObjectStorage,
  feedName: string,
  imageOrigin: string | undefined,
): Promise<string[]> {
  const startedAt = Date.now();
  const games = await prisma.game.findMany({
    where: {
      feed: { name: feedName },
      status: 'active',
      OR: [{ thumbnailKey: null }, { squareThumbnailUrl: { not: null }, squareThumbnailKey: null }],
    },
    select: {
      id: true,
      slug: true,
      thumbnailUrl: true,
      thumbnailKey: true,
      squareThumbnailUrl: true,
      squareThumbnailKey: true,
    },
    orderBy: { publishedAt: 'desc' },
  });
  const results = await inBatches(games, (game) =>
    copyGame(prisma, storage, game, imageOrigin).catch(() => ({
      outcome: 'failed' as const,
      keyed: false,
    })),
  );
  const counts = { copied: 0, skipped: 0, failed: 0 };
  for (const { outcome } of results) {
    counts[outcome] += 1;
  }
  const fields = {
    message: 'Thumbnail copies finished',
    feedName,
    ...counts,
    durationMs: Date.now() - startedAt,
  };
  if (counts.failed > 0) {
    logger.warn(fields);
  } else {
    logger.log(fields);
  }
  return games
    .filter((_, index) => results[index]?.keyed)
    .map(({ slug }) => slug)
    .sort();
}
