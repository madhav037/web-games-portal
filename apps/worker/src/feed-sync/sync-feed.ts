import { Logger } from '@nestjs/common';
import type { Game, GameOrientation, GameStatus, HiddenReason, PrismaClient } from '@wgp/db';
import { categorySlugs } from './categories.js';
import { filterReason, filterReasons, isSameScreenTwoPlayer, tagSlugs } from './filters.js';
import { replaceCategoryLinks, replaceTagLinks } from './game-links.js';
import {
  type CatalogSource,
  feedEntryId,
  type PlaygamaEntry,
  validPlaygamaEntry,
} from './playgama-source.js';

export const PLAYGAMA = 'Playgama';

const safetyStopPercent = 80;

const missingClidWarning =
  'PLAYGAMA_CLID is not set, so embed URLs carry no Playgama partner ID and plays are not credited to us';

const logger = new Logger('FeedSync');

interface RunFields {
  feedId: string;
  startedAt: Date;
  entries?: number;
  failed?: number;
  warning?: string | null;
}

export type FeedSyncRunStatus = 'ok' | 'failed';

export interface SyncOptions {
  playgamaClid?: string;
  onRunRecorded?: (status: FeedSyncRunStatus) => void;
}

interface FailureReason {
  cause: 'download error' | 'write error' | 'safety stop';
  error?: string;
  lastOkEntries?: number;
}

export async function syncFeed(
  prisma: PrismaClient,
  feedName: string,
  source: CatalogSource,
  options: SyncOptions = {},
): Promise<string[]> {
  await prisma.feed.createMany({ data: [{ name: feedName }], skipDuplicates: true });
  const feed = await prisma.feed.findUniqueOrThrow({ where: { name: feedName } });
  let run: RunFields = { feedId: feed.id, startedAt: new Date() };
  try {
    const download = await source();
    const entries = download
      .map(validPlaygamaEntry)
      .filter((entry): entry is PlaygamaEntry => entry !== undefined);
    run = {
      ...run,
      entries: entries.length,
      failed: download.length - entries.length,
      warning: options.playgamaClid ? null : missingClidWarning,
    };
    return await syncDownload(prisma, run, download, entries, options);
  } catch (error) {
    await recordFailedRun(prisma, run, options, {
      cause: run.entries === undefined ? 'download error' : 'write error',
      error: messageOf(error),
    }).catch((writeError: unknown) =>
      logger.error({
        message: 'Could not record the failed Feed sync run',
        feedId: run.feedId,
        error: messageOf(writeError),
      }),
    );
    throw error;
  }
}

async function syncDownload(
  prisma: PrismaClient,
  run: RunFields,
  download: readonly unknown[],
  entries: readonly PlaygamaEntry[],
  options: SyncOptions,
): Promise<string[]> {
  const { feedId, startedAt } = run;
  const lastOkRun = await prisma.feedSyncRun.findFirst({
    where: { feedId, status: 'ok' },
    orderBy: { startedAt: 'desc' },
  });
  const lastOkEntries = lastOkRun?.entries ?? 0;
  if (entries.length === 0 || entries.length * 100 < lastOkEntries * safetyStopPercent) {
    await recordFailedRun(prisma, run, options, { cause: 'safety stop', lastOkEntries });
    return [];
  }
  const firstRun = !lastOkRun;
  const seenAt = startedAt.getTime();
  const games = new Map(
    (await prisma.game.findMany({ where: { feedId } })).map((game) => [game.feedGameId, game]),
  );
  const addedIds = new Set<string>();
  const updatedIds = new Set<string>();
  const synced: [string, PlaygamaEntry][] = [];

  for (const [index, entry] of entries.entries()) {
    const fields = feedOwnedFields(entry, options.playgamaClid);
    const existing = games.get(entry.id);
    if (existing) {
      const data = { ...fields, ...syncedStatus(existing, entry) };
      const changed = (Object.keys(data) as (keyof typeof data)[]).some(
        (key) => existing[key] !== data[key],
      );
      if (changed) {
        await prisma.game.update({ where: { id: existing.id }, data });
        updatedIds.add(existing.id);
      }
      synced.push([existing.id, entry]);
      continue;
    }
    const created = await prisma.game.create({
      data: {
        ...fields,
        ...filteredStatus(entry),
        feedId,
        feedGameId: entry.id,
        slug: await freeSlug(prisma, slugify(entry.title)),
        publishedAt: new Date(firstRun ? seenAt - index : seenAt),
      },
    });
    games.set(entry.id, created);
    addedIds.add(created.id);
    synced.push([created.id, entry]);
  }

  const labelsByGame = (labels: (entry: PlaygamaEntry) => string[]) =>
    new Map(synced.map(([gameId, entry]) => [gameId, labels(entry)]));
  const relinked = [
    ...(await replaceCategoryLinks(
      prisma,
      feedId,
      labelsByGame((entry) => categorySlugs(entry.genres ?? [])),
    )),
    ...(await replaceTagLinks(
      prisma,
      feedId,
      labelsByGame((entry) => tagSlugs(entry.tags ?? [])),
    )),
  ];
  for (const gameId of relinked) {
    updatedIds.add(gameId);
  }

  const removed = await prisma.game.updateManyAndReturn({
    where: {
      feedId,
      feedGameId: { notIn: download.flatMap((raw) => feedEntryId(raw) ?? []) },
      OR: [{ status: { in: ['active', 'broken'] } }, { hiddenReason: { in: [...filterReasons] } }],
    },
    data: { status: 'hidden', hiddenReason: 'removedFromFeed' },
    select: { slug: true },
  });

  const hidden = await prisma.game.count({
    where: { feedId, status: 'hidden', hiddenReason: { not: 'manual' } },
  });
  const uncategorised = await prisma.game.count({ where: { feedId, categories: { none: {} } } });

  await prisma.feedSyncRun.create({
    data: {
      ...run,
      finishedAt: new Date(),
      status: 'ok',
      added: addedIds.size,
      updated: [...updatedIds].filter((id) => !addedIds.has(id)).length + removed.length,
      hidden,
      uncategorised,
    },
  });
  options.onRunRecorded?.('ok');

  const changedIds = new Set([...addedIds, ...updatedIds]);
  const changedGames = [...games.values()].filter((game) => changedIds.has(game.id));
  return [...changedGames, ...removed].map((game) => game.slug).sort();
}

async function recordFailedRun(
  prisma: PrismaClient,
  run: RunFields,
  { onRunRecorded }: SyncOptions,
  reason: FailureReason,
): Promise<void> {
  logger.error({
    message: 'Feed sync run failed',
    feedId: run.feedId,
    entries: run.entries ?? 0,
    failed: run.failed ?? 0,
    ...reason,
  });
  await prisma.feedSyncRun.create({ data: { ...run, finishedAt: new Date(), status: 'failed' } });
  onRunRecorded?.('failed');
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function syncedStatus(
  game: Game,
  entry: PlaygamaEntry,
): Partial<ReturnType<typeof filteredStatus>> {
  if (game.hiddenReason === 'manual') {
    return {};
  }
  const status = filteredStatus(entry);
  return game.status === 'broken' && status.status === 'active' ? {} : status;
}

function filteredStatus(entry: PlaygamaEntry): {
  status: GameStatus;
  hiddenReason: HiddenReason | null;
} {
  const hiddenReason = filterReason(entry);
  return { status: hiddenReason ? 'hidden' : 'active', hiddenReason };
}

function isSquareArt(image: string): boolean {
  return new URL(image).pathname.includes('/icon/');
}

function feedOwnedFields(entry: PlaygamaEntry, playgamaClid: string | undefined) {
  const mobileReady = entry.mobileReady ?? [];
  return {
    title: entry.title,
    description: entry.description ?? null,
    howToPlay: entry.howToPlayText ?? null,
    orientation: orientationOf(entry.screenOrientation),
    playsOnPhone: mobileReady.includes('For Android') || mobileReady.includes('For IOS'),
    playsOnPc: mobileReady.includes('For Desktop'),
    hasInGamePurchases: entry.inGamePurchases === 'Yes',
    embedUrl: playgamaClid ? withClid(entry.gameURL, playgamaClid) : entry.gameURL,
    thumbnailUrl: entry.images.find((image) => !isSquareArt(image)) ?? entry.images[0],
    squareThumbnailUrl: entry.images.find(isSquareArt) ?? null,
    sameScreenTwoPlayer: isSameScreenTwoPlayer(entry),
  };
}

function withClid(gameUrl: string, clid: string): string {
  const url = new URL(gameUrl);
  url.searchParams.set('clid', clid);
  return url.href;
}

function orientationOf(screen: PlaygamaEntry['screenOrientation']): GameOrientation | null {
  if (screen?.horizontal && screen.vertical) {
    return 'both';
  }
  if (screen?.horizontal) {
    return 'landscape';
  }
  return screen?.vertical ? 'portrait' : null;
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
