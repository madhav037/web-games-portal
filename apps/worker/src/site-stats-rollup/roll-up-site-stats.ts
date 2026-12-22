import type { PrismaClient } from '@wgp/db';

const dayMs = 24 * 60 * 60 * 1000;

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export async function rollUpSiteStats(prisma: PrismaClient, now: Date): Promise<void> {
  for (const day of [utcDay(now.getTime() - dayMs), utcDay(now.getTime())]) {
    await prisma.$executeRaw`
      WITH game_totals AS (
        SELECT coalesce(sum(plays), 0) AS plays, coalesce(sum(minutes), 0) AS minutes
        FROM game_stats_daily
        WHERE date = ${day}::date
      )
      INSERT INTO site_stats_daily (date, plays, minutes, updated_at)
      SELECT ${day}::date, game_totals.plays, game_totals.minutes, now()
      FROM game_totals
      ON CONFLICT (date) DO UPDATE
        SET plays = EXCLUDED.plays, minutes = EXCLUDED.minutes, updated_at = now()
        WHERE (site_stats_daily.plays, site_stats_daily.minutes)
          IS DISTINCT FROM (EXCLUDED.plays, EXCLUDED.minutes)`;
  }
}
