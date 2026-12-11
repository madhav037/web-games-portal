import { Logger } from '@nestjs/common';
import { type PrismaClient, shareImageFile, thumbnailFile, thumbnailKey } from '@wgp/db';
import type { Env } from '../common/env.js';
import { inBatches } from '../common/in-batches.js';
import { withOrigin } from '../common/with-origin.js';
import { GAMEPIX } from '../feed-sync/gamepix-source.js';
import { PLAYGAMA } from '../feed-sync/playgama-source.js';
import type { ObjectStorage } from './object-storage.js';
import { resizeThumbnail } from './resize-thumbnail.js';

const immutable = 'public, max-age=31536000, immutable';
const downloadTimeoutMs = 20_000;

const logger = new Logger('Thumbnails');

type Outcome = 'copied' | 'skipped' | 'failed';

interface CopiedGame {
  id: string;
  slug: string;
  thumbnailUrl: string;
}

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

async function upload(storage: ObjectStorage, key: string, source: Uint8Array): Promise<void> {
  const { widths, share } = await resizeThumbnail(source);
  await storage.put(shareImageFile(key), share, {
    contentType: 'image/jpeg',
    cacheControl: immutable,
  });
  for (const { width, body } of widths) {
    await storage.put(thumbnailFile(key, width), body, {
      contentType: 'image/webp',
      cacheControl: immutable,
    });
  }
}

async function copyGame(
  prisma: PrismaClient,
  storage: ObjectStorage,
  game: CopiedGame,
  imageOrigin: string | undefined,
): Promise<{ outcome: Outcome; keyed: boolean }> {
  const key = thumbnailKey(game.slug, game.thumbnailUrl);
  const stored = await storage.head(thumbnailFile(key, 1280));
  if (!stored) {
    await upload(storage, key, await download(game.thumbnailUrl, imageOrigin));
  }
  const { count } = await prisma.game.updateMany({
    where: { id: game.id, thumbnailUrl: game.thumbnailUrl },
    data: { thumbnailKey: key },
  });
  return { outcome: stored ? 'skipped' : 'copied', keyed: count > 0 };
}

export async function copyThumbnails(
  prisma: PrismaClient,
  storage: ObjectStorage,
  feedName: string,
  imageOrigin: string | undefined,
): Promise<string[]> {
  const startedAt = Date.now();
  const games = await prisma.game.findMany({
    where: { feed: { name: feedName }, status: 'active', thumbnailKey: null },
    select: { id: true, slug: true, thumbnailUrl: true },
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
