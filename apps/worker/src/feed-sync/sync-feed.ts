import type {
  Game,
  GameOrientation,
  GameStatus,
  HiddenReason,
  Prisma,
  PrismaClient,
} from '@wgp/db';
import { categorySlugs } from './categories.js';
import { filterReason, filterReasons, tagSlugs } from './filters.js';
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

export async function syncFeed(
  prisma: PrismaClient,
  feedName: string,
  source: CatalogSource,
  playgamaClid?: string,
): Promise<void> {
  await prisma.feed.createMany({ data: [{ name: feedName }], skipDuplicates: true });
  const feed = await prisma.feed.findUniqueOrThrow({ where: { name: feedName } });
  const startedAt = new Date();
  try {
    await syncDownload(prisma, feed.id, startedAt, await source(), playgamaClid);
  } catch (error) {
    await recordFailedRun(prisma, { feedId: feed.id, startedAt });
    throw error;
  }
}

async function syncDownload(
  prisma: PrismaClient,
  feedId: string,
  startedAt: Date,
  download: readonly unknown[],
  playgamaClid: string | undefined,
): Promise<void> {
  const entries = download
    .map(validPlaygamaEntry)
    .filter((entry): entry is PlaygamaEntry => entry !== undefined);
  const runFields = {
    feedId,
    startedAt,
    entries: entries.length,
    failed: download.length - entries.length,
    warning: playgamaClid ? null : missingClidWarning,
  };
  const lastOkRun = await prisma.feedSyncRun.findFirst({
    where: { feedId, status: 'ok' },
    orderBy: { startedAt: 'desc' },
  });
  const lastOkEntries = lastOkRun?.entries ?? 0;
  if (entries.length === 0 || entries.length * 100 < lastOkEntries * safetyStopPercent) {
    await recordFailedRun(prisma, runFields);
    return;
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
    const fields = feedOwnedFields(entry, playgamaClid);
    const existing = games.get(entry.id);
    if (existing) {
      const data = { ...fields, ...(keepsStatus(existing) ? {} : filteredStatus(entry)) };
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

  const removed = await prisma.game.updateMany({
    where: {
      feedId,
      feedGameId: { notIn: download.flatMap((raw) => feedEntryId(raw) ?? []) },
      OR: [{ status: 'active' }, { hiddenReason: { in: [...filterReasons] } }],
    },
    data: { status: 'hidden', hiddenReason: 'removedFromFeed' },
  });

  const hidden = await prisma.game.count({
    where: { feedId, status: 'hidden', hiddenReason: { not: 'manual' } },
  });
  const uncategorised = await prisma.game.count({ where: { feedId, categories: { none: {} } } });

  await prisma.feedSyncRun.create({
    data: {
      ...runFields,
      finishedAt: new Date(),
      status: 'ok',
      added: addedIds.size,
      updated: [...updatedIds].filter((id) => !addedIds.has(id)).length + removed.count,
      hidden,
      uncategorised,
    },
  });
}

function recordFailedRun(
  prisma: PrismaClient,
  data: Omit<Prisma.FeedSyncRunUncheckedCreateInput, 'finishedAt' | 'status'>,
): Promise<unknown> {
  return prisma.feedSyncRun.create({ data: { ...data, finishedAt: new Date(), status: 'failed' } });
}

function keepsStatus(game: Game): boolean {
  return game.status === 'broken' || game.hiddenReason === 'manual';
}

function filteredStatus(entry: PlaygamaEntry): {
  status: GameStatus;
  hiddenReason: HiddenReason | null;
} {
  const hiddenReason = filterReason(entry);
  return { status: hiddenReason ? 'hidden' : 'active', hiddenReason };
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
    thumbnailUrl: entry.images[0],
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
