import { Logger } from '@nestjs/common';
import { type Game, type GameStatus, type HiddenReason, Prisma, type PrismaClient } from '@wgp/db';
import { type FeedAdapter, type FeedEntry, feedEntryId } from './feed-adapter.js';
import { feedPriority } from './feeds.js';
import { filterReasons } from './filters.js';
import { replaceCategoryLinks, replaceTagLinks } from './game-links.js';

const safetyStopPercent = 80;

const longestFeedGameId = 200;

const longestEntryJson = 100_000;

const longestSlug = 100;

const adminOnlyFields = new Set(['swipeFeedSuggested', 'swipeFeedRank', 'feedQuality']);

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
  onRunRecorded?: (status: FeedSyncRunStatus) => void;
}

interface FailureReason {
  cause: 'download error' | 'write error' | 'safety stop';
  error?: string;
  lastOkEntries?: number;
}

export async function syncFeed<Entry extends FeedEntry>(
  prisma: PrismaClient,
  feedName: string,
  adapter: FeedAdapter<Entry>,
  options: SyncOptions = {},
): Promise<string[]> {
  await prisma.feed.createMany({ data: [{ name: feedName }], skipDuplicates: true });
  const feed = await prisma.feed.findUniqueOrThrow({ where: { name: feedName } });
  let run: RunFields = { feedId: feed.id, startedAt: new Date() };
  try {
    const download = await adapter.download();
    const entries = download
      .map((raw) => (storable(raw) ? adapter.validEntry(raw) : undefined))
      .filter((entry) => entry !== undefined);
    run = {
      ...run,
      entries: entries.length,
      failed: download.length - entries.length,
      warning: adapter.warning,
    };
    return await syncDownload(prisma, run, feedName, adapter, download, entries, options);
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

async function syncDownload<Entry extends FeedEntry>(
  prisma: PrismaClient,
  run: RunFields,
  feedName: string,
  adapter: FeedAdapter<Entry>,
  download: readonly unknown[],
  entries: readonly Entry[],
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
  const synced: [string, Entry][] = [];
  const takenTitles = await titlesActiveInEarlierFeeds(prisma, feedName);
  const filterReasonOf = (entry: Entry) =>
    adapter.filterReason(entry) ??
    (takenTitles.has(duplicateKey(entry.title)) ? 'duplicate' : null);

  for (const [index, entry] of (firstRun ? adapter.firstRunOrder(entries) : entries).entries()) {
    const existing = games.get(entry.id);
    if (existing) {
      if (await updateExisting(prisma, existing, entry, adapter, filterReasonOf(entry))) {
        updatedIds.add(existing.id);
      }
      synced.push([existing.id, entry]);
      continue;
    }
    const slug = await freeSlug(prisma, slugify(entry.title));
    const created = await prisma.game.create({
      data: {
        ...adapter.feedOwnedFields(entry, slug),
        ...statusFor(filterReasonOf(entry)),
        feedId,
        feedGameId: entry.id,
        slug,
        publishedAt: new Date(firstRun ? seenAt - index : seenAt),
      },
    });
    games.set(entry.id, created);
    addedIds.add(created.id);
    synced.push([created.id, entry]);
  }

  const labelsByGame = (labels: (entry: Entry) => string[]) =>
    new Map(synced.map(([gameId, entry]) => [gameId, labels(entry)]));
  const relinked = [
    ...(await replaceCategoryLinks(
      prisma,
      feedId,
      labelsByGame((entry) => adapter.categorySlugs(entry)),
    )),
    ...(await replaceTagLinks(
      prisma,
      feedId,
      labelsByGame((entry) => adapter.tagSlugs(entry)),
    )),
  ];
  for (const gameId of relinked) {
    updatedIds.add(gameId);
  }

  const downloadedIds = new Set(download.flatMap((raw) => feedEntryId(raw) ?? []));
  const missingIds = [...games.values()]
    .filter((game) => !downloadedIds.has(game.feedGameId))
    .map((game) => game.id);
  await prisma.game.updateMany({
    where: { id: { in: missingIds }, status: 'broken' },
    data: { hiddenWhileBroken: true },
  });
  const removed = await prisma.game.updateManyAndReturn({
    where: {
      id: { in: missingIds },
      OR: [{ status: { in: ['active', 'broken'] } }, { hiddenReason: { in: [...filterReasons] } }],
    },
    data: { status: 'hidden', hiddenReason: 'removedFromFeed' },
    select: { slug: true },
  });

  const hidden = await prisma.game.count({
    where: { feedId, status: 'hidden', hiddenReason: { not: 'manual' } },
  });
  const uncategorised = await prisma.game.count({ where: { feedId, categories: { none: {} } } });

  const changedIds = new Set([...addedIds, ...updatedIds]);
  const changedGames = [...games.values()].filter((game) => changedIds.has(game.id));
  const { unpurgedGameSlugs } = await prisma.feed.findUniqueOrThrow({ where: { id: feedId } });
  const gameSlugs = [
    ...new Set([...unpurgedGameSlugs, ...[...changedGames, ...removed].map((game) => game.slug)]),
  ].sort();
  if (gameSlugs.length > 0) {
    await prisma.feed.update({ where: { id: feedId }, data: { unpurgedGameSlugs: gameSlugs } });
  }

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
  return gameSlugs;
}

export async function forgetPurgedGameSlugs(prisma: PrismaClient, feedName: string): Promise<void> {
  await prisma.feed.update({ where: { name: feedName }, data: { unpurgedGameSlugs: [] } });
}

async function updateExisting<Entry extends FeedEntry>(
  prisma: PrismaClient,
  read: Game,
  entry: Entry,
  adapter: FeedAdapter<Entry>,
  filterReason: HiddenReason | null,
): Promise<boolean> {
  let existing: Game | null = read;
  while (existing) {
    const fields = adapter.feedOwnedFields(entry, existing.slug);
    const data = {
      ...fields,
      sameScreenTwoPlayer: existing.sameScreenTwoPlayerOverride ?? fields.sameScreenTwoPlayer,
      ...syncedStatus(existing, filterReason),
    };
    const current = existing;
    const changed = Object.fromEntries(
      Object.entries(data).filter(([key, value]) => current[key as keyof Game] !== value),
    );
    if (Object.keys(changed).length === 0) return false;
    try {
      await prisma.game.update({
        where: {
          id: existing.id,
          status: existing.status,
          hiddenReason: existing.hiddenReason,
          sameScreenTwoPlayerOverride: existing.sameScreenTwoPlayerOverride,
        },
        data: { ...changed, ...staleThumbnailKeys(existing, data) },
      });
      return Object.keys(changed).some((field) => !adminOnlyFields.has(field));
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')) {
        throw error;
      }
    }
    existing = await prisma.game.findUnique({ where: { id: existing.id } });
  }
  return false;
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

function storable(raw: unknown): boolean {
  const json = JSON.stringify(raw);
  return (
    json.length <= longestEntryJson &&
    !json.includes('\\u0000') &&
    (feedEntryId(raw)?.length ?? 0) <= longestFeedGameId
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function staleThumbnailKeys(
  game: Game,
  art: Pick<Game, 'thumbnailUrl' | 'squareThumbnailUrl'>,
): Partial<Pick<Game, 'thumbnailKey' | 'squareThumbnailKey'>> {
  return {
    ...(art.thumbnailUrl !== game.thumbnailUrl && { thumbnailKey: null }),
    ...(art.squareThumbnailUrl !== game.squareThumbnailUrl && { squareThumbnailKey: null }),
  };
}

function syncedStatus(
  game: Game,
  hiddenReason: HiddenReason | null,
): Partial<Pick<Game, 'status' | 'hiddenReason' | 'hiddenWhileBroken'>> {
  if (game.hiddenReason === 'manual') {
    return {};
  }
  const wasBroken = game.status === 'broken' || game.hiddenWhileBroken;
  if (hiddenReason) return { ...statusFor(hiddenReason), hiddenWhileBroken: wasBroken };
  if (game.status === 'broken') return {};
  return wasBroken ? { status: 'broken', hiddenReason: null } : statusFor(null);
}

function statusFor(hiddenReason: HiddenReason | null): {
  status: GameStatus;
  hiddenReason: HiddenReason | null;
} {
  return { status: hiddenReason ? 'hidden' : 'active', hiddenReason };
}

async function titlesActiveInEarlierFeeds(
  prisma: PrismaClient,
  feedName: string,
): Promise<Set<string>> {
  const earlierFeeds = feedPriority.slice(0, Math.max(0, feedPriority.indexOf(feedName)));
  const games = await prisma.game.findMany({
    where: { status: 'active', feed: { name: { in: earlierFeeds } } },
    select: { title: true },
  });
  return new Set(games.map((game) => duplicateKey(game.title)));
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

function foldedTitle(title: string, separators: RegExp): string {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(separators, '-')
    .replace(/^-|-$/g, '');
}

function duplicateKey(title: string): string {
  return foldedTitle(title, /[^\p{L}\p{N}]+/gu) || title.trim().toLowerCase();
}

function slugify(title: string): string {
  const slug = foldedTitle(title, /[^a-z0-9]+/g);
  const cut = slug.length > longestSlug ? slug.slice(0, longestSlug + 1) : slug;
  return (cut.length > longestSlug ? cut.slice(0, cut.lastIndexOf('-')) : cut) || 'game';
}
