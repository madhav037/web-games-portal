import { Logger } from '@nestjs/common';
import { type PrismaClient, shareImageFile, thumbnailFile, thumbnailKey } from '@wgp/db';
import type { Env } from '../common/env.js';
import { inBatches } from '../common/in-batches.js';
import { withOrigin } from '../common/with-origin.js';
import { GAMEDISTRIBUTION } from '../feed-sync/gamedistribution-source.js';
import { GAMEPIX } from '../feed-sync/gamepix-source.js';
import { PLAYGAMA } from '../feed-sync/playgama-source.js';
import type { ObjectStorage } from './object-storage.js';
import { type ResizedWidths, resizeThumbnail, resizeWidths } from './resize-thumbnail.js';

const immutable = 'public, max-age=31536000, immutable';
const maxRedirects = 3;
const maxImageBytes = 10 * 1024 * 1024;

const logger = new Logger('Thumbnails');

export type ThumbnailCopyOutcome = 'copied' | 'skipped' | 'failed';

export interface CopyOptions {
  imageOrigin?: string;
  downloadTimeoutMs?: number;
}

export interface CopyResult {
  gameSlugs: string[];
  counts: Record<ThumbnailCopyOutcome, number>;
}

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
    [GAMEDISTRIBUTION]: env.GAMEDISTRIBUTION_GAME_ORIGIN,
  };
  return overrides[feedName] || undefined;
}

async function download(
  href: string,
  imageOrigin: string | undefined,
  timeoutMs: number,
): Promise<Uint8Array> {
  if (new URL(href).protocol !== 'https:') {
    throw new Error('Feed image URL is not https');
  }
  const allowedProtocol = imageOrigin ? new URL(imageOrigin).protocol : 'https:';
  const signal = AbortSignal.timeout(timeoutMs);
  let url = imageOrigin ? withOrigin(href, imageOrigin) : new URL(href);
  for (let redirects = 0; redirects <= maxRedirects; redirects++) {
    if (url.protocol !== allowedProtocol) {
      throw new Error('Feed image redirected away from https');
    }
    const response = await fetch(url, { signal, redirect: 'manual' });
    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) {
      return readImage(response);
    }
    await response.body?.cancel();
    url = new URL(location, url);
  }
  throw new Error(`Feed image redirected more than ${maxRedirects} times`);
}

async function readImage(response: Response): Promise<Uint8Array> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  const declaredBytes = Number(response.headers.get('content-length') ?? 0);
  const refusal = !response.ok
    ? `Feed image answered HTTP ${response.status}`
    : !contentType.startsWith('image/')
      ? 'Feed image is not an image'
      : declaredBytes > maxImageBytes
        ? 'Feed image is too large'
        : undefined;
  if (refusal || !response.body) {
    await response.body?.cancel();
    throw new Error(refusal ?? 'Feed image has no body');
  }
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maxImageBytes) {
      throw new Error('Feed image is too large');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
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
  downloadTimeoutMs: number,
): Promise<{ uploaded: boolean; keyed: boolean }> {
  const key = thumbnailKey(game.slug, sourceUrl);
  const stored = await storage.head(thumbnailFile(key, 1280));
  if (!stored) {
    await upload(storage, key, await download(sourceUrl, imageOrigin, downloadTimeoutMs), art);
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
  { imageOrigin, downloadTimeoutMs = 20_000 }: CopyOptions,
): Promise<{ outcome: ThumbnailCopyOutcome; keyed: boolean }> {
  const missing: [Art, string][] = [];
  if (game.thumbnailKey === null) missing.push(['wide', game.thumbnailUrl]);
  if (game.squareThumbnailUrl !== null && game.squareThumbnailKey === null) {
    missing.push(['square', game.squareThumbnailUrl]);
  }
  let uploaded = false;
  let keyed = false;
  try {
    for (const [art, sourceUrl] of missing) {
      const copy = await copyArt(
        prisma,
        storage,
        game,
        art,
        sourceUrl,
        imageOrigin,
        downloadTimeoutMs,
      );
      uploaded ||= copy.uploaded;
      keyed ||= copy.keyed;
    }
  } catch {
    return { outcome: 'failed', keyed };
  }
  return { outcome: uploaded ? 'copied' : 'skipped', keyed };
}

export async function copyThumbnails(
  prisma: PrismaClient,
  storage: ObjectStorage,
  feedName: string,
  options: CopyOptions,
): Promise<CopyResult> {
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
  const results = await inBatches(games, (game) => copyGame(prisma, storage, game, options));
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
  const gameSlugs = games
    .filter((_, index) => results[index]?.keyed)
    .map(({ slug }) => slug)
    .sort();
  return { gameSlugs, counts };
}
