import { Logger } from '@nestjs/common';
import type { GameStatus, PrismaClient } from '@wgp/db';
import type { Env } from '../common/env.js';
import { inBatches } from '../common/in-batches.js';
import { withOrigin } from '../common/with-origin.js';
import { GAMEPIX } from '../feed-sync/gamepix-source.js';
import { PLAYGAMA } from '../feed-sync/playgama-source.js';
import { rememberUnpurgedGameSlugs } from './unpurged-game-slugs.js';

export const PLAYGAMA_GAME_ORIGIN = 'https://playgama.com';
export const GAMEPIX_GAME_ORIGIN = 'https://play.gamepix.com';

export type GameOrigins = Partial<Record<string, string>>;

export function checkedFeeds(env: Env): GameOrigins {
  return {
    [PLAYGAMA]: env.PLAYGAMA_GAME_ORIGIN || PLAYGAMA_GAME_ORIGIN,
    [GAMEPIX]: env.GAMEPIX_GAME_ORIGIN || GAMEPIX_GAME_ORIGIN,
  };
}

const probeTimeoutMs = 15_000;
const safetyStopPercent = 20;
const userAgent = 'Mozilla/5.0 (compatible; GameHealthCheck/1.0)';

const logger = new Logger('HealthCheck');

interface ProbeResult {
  passed: boolean;
  status: number | null;
  error: string | null;
}

interface CheckedGame {
  id: string;
  slug: string;
  embedUrl: string;
  status: GameStatus;
}

interface GameResult {
  game: CheckedGame;
  failedProbes: number;
  last: ProbeResult;
}

export async function checkFeedHealth(
  prisma: PrismaClient,
  feedName: string,
  gameOrigins: GameOrigins,
): Promise<string[]> {
  const gameOrigin = gameOrigins[feedName];
  if (!gameOrigin) {
    logger.warn(
      `The health check covers only the ${Object.keys(gameOrigins).join(' and ')} Feeds, so "${feedName}" is skipped`,
    );
    return [];
  }
  const feed = await prisma.feed.findUnique({ where: { name: feedName } });
  if (!feed) {
    return [];
  }
  const startedAt = new Date();
  try {
    const games = await prisma.game.findMany({
      where: { feedId: feed.id, status: { in: ['active', 'broken'] }, hiddenWhileBroken: false },
      select: { id: true, slug: true, embedUrl: true, status: true },
      orderBy: { slug: 'asc' },
    });
    const results = await checkGames(games, gameOrigin);
    const failed = results.filter(({ failedProbes }) => failedProbes === 2);
    const safetyStop = failed.length * 100 > results.length * safetyStopPercent;
    const checkedAt = new Date();
    const { broken, recovered, gameSlugs } = await prisma.$transaction(async (tx) => {
      const broken = safetyStop
        ? []
        : await tx.game.updateManyAndReturn({
            where: { id: { in: failed.map(({ game }) => game.id) }, status: 'active' },
            data: { status: 'broken' },
            select: { id: true, slug: true },
          });
      const recovered = await tx.game.updateManyAndReturn({
        where: {
          id: {
            in: results
              .filter(({ game, failedProbes }) => game.status === 'broken' && failedProbes < 2)
              .map(({ game }) => game.id),
          },
          status: 'broken',
          hiddenWhileBroken: false,
        },
        data: { status: 'active' },
        select: { id: true, slug: true },
      });
      const changedSlugs = [...broken, ...recovered].map(({ slug }) => slug);
      return {
        broken,
        recovered,
        gameSlugs: await rememberUnpurgedGameSlugs(tx, feed.id, changedSlugs),
      };
    });
    const brokenIds = new Set(broken.map(({ id }) => id));
    for (const { game, failedProbes, last } of results) {
      await saveHealthCheck(prisma, game.id, failedProbes, last, checkedAt, brokenIds.has(game.id));
    }
    const counts = {
      checked: results.length,
      failed: failed.length,
      newlyBroken: broken.length,
      recovered: recovered.length,
    };
    const outcome = safetyStop
      ? { status: 'failed' as const, cause: 'safety-stop' }
      : { status: 'ok' as const };
    await prisma.healthCheckRun.create({
      data: { feedId: feed.id, startedAt, finishedAt: new Date(), ...outcome, ...counts },
    });
    if (safetyStop) {
      logger.error({ message: 'Health check run failed', feed: feedName, ...outcome, ...counts });
    } else {
      logger.log({ message: 'Health check run finished', feed: feedName, ...outcome, ...counts });
    }
    return gameSlugs;
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    logger.error({ message: 'Health check run failed', feed: feedName, status: 'failed', cause });
    await prisma.healthCheckRun
      .create({
        data: { feedId: feed.id, startedAt, finishedAt: new Date(), status: 'failed', cause },
      })
      .catch(() => undefined);
    throw error;
  }
}

export async function saveHealthCheck(
  prisma: PrismaClient,
  gameId: string,
  failedProbes: number,
  last: ProbeResult,
  checkedAt: Date,
  markedBroken: boolean,
): Promise<void> {
  const fields = {
    checkedAt,
    passed: failedProbes < 2,
    failedProbes,
    lastStatus: last.status,
    lastError: last.error,
    ...(markedBroken ? { brokenAt: checkedAt } : {}),
  };
  await prisma.gameHealthCheck.upsert({
    where: { gameId },
    create: { gameId, ...fields },
    update: fields,
  });
}

async function checkGames(games: CheckedGame[], gameOrigin: string): Promise<GameResult[]> {
  const firstProbes = await inBatches(games, (game) => probe(game.embedUrl, gameOrigin));
  const failedOnce = games.filter((_, index) => !firstProbes[index]?.passed);
  const secondProbes = new Map(
    (await inBatches(failedOnce, (game) => probe(game.embedUrl, gameOrigin))).map(
      (result, index) => [failedOnce[index]?.id, result],
    ),
  );
  return games.map((game, index) => {
    const first = firstProbes[index] ?? { passed: false, status: null, error: 'not probed' };
    const second = secondProbes.get(game.id);
    if (!second) {
      return { game, failedProbes: 0, last: first };
    }
    return { game, failedProbes: second.passed ? 1 : 2, last: second };
  });
}

export async function probe(embedUrl: string, gameOrigin: string): Promise<ProbeResult> {
  const url = withOrigin(embedUrl, gameOrigin);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': userAgent },
      signal: AbortSignal.timeout(probeTimeoutMs),
    });
    await response.body?.cancel();
    return { passed: response.ok, status: response.status, error: null };
  } catch (error) {
    return { passed: false, status: null, error: errorName(error) };
  }
}

function errorName(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const { cause } = error;
  if (typeof cause === 'object' && cause !== null && 'code' in cause) {
    return String(cause.code);
  }
  return error.name;
}
