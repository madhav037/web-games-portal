import type { PrismaClient } from '@wgp/db';

const dayMs = 24 * 60 * 60 * 1000;

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export async function rollUpSiteStats(prisma: PrismaClient, now: Date): Promise<void> {
  for (const day of [utcDay(now.getTime() - dayMs), utcDay(now.getTime())]) {
    await prisma.$executeRaw`
      WITH game_totals AS (
        SELECT coalesce(sum(plays), 0) AS plays, coalesce(sum(minutes), 0) AS minutes,
          coalesce(sum(swipe_plays), 0) AS swipe_plays, coalesce(sum(swipe_minutes), 0) AS swipe_minutes
        FROM game_stats_daily
        WHERE date = ${day}::date
      ),
      utc_day AS (
        SELECT ${day}::date::timestamp AT TIME ZONE 'UTC' AS starts,
          (${day}::date + 1)::timestamp AT TIME ZONE 'UTC' AS ends
      ),
      account_totals AS (
        SELECT count(*) AS new_accounts
        FROM users, utc_day
        WHERE created_at >= utc_day.starts AND created_at < utc_day.ends
      ),
      rating_totals AS (
        SELECT count(*) FILTER (WHERE value = 1) AS likes,
          count(*) FILTER (WHERE value = -1) AS dislikes
        FROM ratings, utc_day
        WHERE created_at >= utc_day.starts AND created_at < utc_day.ends
      )
      INSERT INTO site_stats_daily (date, plays, minutes, swipe_plays, swipe_minutes,
        new_accounts, likes, dislikes, updated_at)
      SELECT ${day}::date, game_totals.plays, game_totals.minutes,
        game_totals.swipe_plays, game_totals.swipe_minutes,
        account_totals.new_accounts, rating_totals.likes, rating_totals.dislikes, now()
      FROM game_totals, account_totals, rating_totals
      ON CONFLICT (date) DO UPDATE
        SET plays = EXCLUDED.plays, minutes = EXCLUDED.minutes,
          swipe_plays = EXCLUDED.swipe_plays, swipe_minutes = EXCLUDED.swipe_minutes,
          new_accounts = EXCLUDED.new_accounts, likes = EXCLUDED.likes,
          dislikes = EXCLUDED.dislikes, updated_at = now()
        WHERE (site_stats_daily.plays, site_stats_daily.minutes,
            site_stats_daily.swipe_plays, site_stats_daily.swipe_minutes,
            site_stats_daily.new_accounts, site_stats_daily.likes, site_stats_daily.dislikes)
          IS DISTINCT FROM (EXCLUDED.plays, EXCLUDED.minutes,
            EXCLUDED.swipe_plays, EXCLUDED.swipe_minutes,
            EXCLUDED.new_accounts, EXCLUDED.likes, EXCLUDED.dislikes)`;
  }
}
