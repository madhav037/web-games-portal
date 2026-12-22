import type { PrismaClient } from '@wgp/db';

export async function backfillSiteStats(prisma: PrismaClient): Promise<number> {
  return prisma.$executeRaw`
    INSERT INTO site_stats_daily (date, plays, minutes, updated_at)
    SELECT date, sum(plays), sum(minutes), now()
    FROM game_stats_daily
    GROUP BY date
    ON CONFLICT (date) DO UPDATE
      SET plays = coalesce(site_stats_daily.plays, EXCLUDED.plays),
        minutes = coalesce(site_stats_daily.minutes, EXCLUDED.minutes),
        updated_at = now()
      WHERE site_stats_daily.plays IS NULL OR site_stats_daily.minutes IS NULL`;
}
