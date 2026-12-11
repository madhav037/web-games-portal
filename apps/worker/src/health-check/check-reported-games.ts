import { setTimeout } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import type { PrismaClient } from '@wgp/db';
import { PLAYGAMA } from '../feed-sync/playgama-source.js';
import { inBatches } from '../common/in-batches.js';
import { PLAYGAMA_GAME_ORIGIN, probe, saveHealthCheck } from './check-feed-health.js';

const gamesPerRun = 20;
const secondProbeDelayMs = 30_000;

const logger = new Logger('HealthCheck');

interface ReportedGame {
  id: string;
  slug: string;
  embedUrl: string;
}

export async function checkReportedGames(
  prisma: PrismaClient,
  gameOrigin = PLAYGAMA_GAME_ORIGIN,
  wait: (ms: number) => Promise<unknown> = setTimeout,
): Promise<string[]> {
  const games = await prisma.$queryRaw<ReportedGame[]>`
    SELECT g.id, g.slug, g.embed_url AS "embedUrl"
    FROM games g
    JOIN feeds f ON f.id = g.feed_id
    JOIN reports r ON r.game_id = g.id AND r.reason IN ('not-loading', 'stuck')
    LEFT JOIN game_health_checks c ON c.game_id = g.id
    WHERE f.name = ${PLAYGAMA}
      AND g.status = 'active'
      AND (
        c.checked_at IS NULL
        OR (r.created_at > c.checked_at AND c.checked_at <= now() - interval '15 minutes')
      )
    GROUP BY g.id
    ORDER BY min(r.created_at), g.slug
    LIMIT ${gamesPerRun}
  `;
  const broken = await inBatches(games, async (game) => {
    const first = await probe(game.embedUrl, gameOrigin);
    let failedProbes = 0;
    let last = first;
    if (!first.passed) {
      await wait(secondProbeDelayMs);
      last = await probe(game.embedUrl, gameOrigin);
      failedProbes = last.passed ? 1 : 2;
    }
    const checkedAt = new Date();
    const { count } =
      failedProbes === 2
        ? await prisma.game.updateMany({
            where: { id: game.id, status: 'active' },
            data: { status: 'broken' },
          })
        : { count: 0 };
    await saveHealthCheck(prisma, game.id, failedProbes, last, checkedAt, count > 0);
    if (count === 0) {
      return null;
    }
    logger.warn({
      message: 'Reported Game marked broken',
      game: game.slug,
      failedProbes,
      lastStatus: last.status,
      lastError: last.error,
    });
    return game.slug;
  });
  return broken.filter((slug) => slug !== null).sort();
}
