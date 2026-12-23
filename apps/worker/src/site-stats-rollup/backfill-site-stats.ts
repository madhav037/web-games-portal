import type { PrismaClient } from '@wgp/db';

export async function backfillSiteStats(
  prisma: PrismaClient,
): Promise<{ plays: number; newAccounts: number }> {
  const plays = await prisma.$executeRaw`
    INSERT INTO site_stats_daily (date, plays, minutes, updated_at)
    SELECT date, sum(plays), sum(minutes), now()
    FROM game_stats_daily
    GROUP BY date
    ON CONFLICT (date) DO UPDATE
      SET plays = coalesce(site_stats_daily.plays, EXCLUDED.plays),
        minutes = coalesce(site_stats_daily.minutes, EXCLUDED.minutes),
        updated_at = now()
      WHERE site_stats_daily.plays IS NULL OR site_stats_daily.minutes IS NULL`;
  const newAccounts = await prisma.$executeRaw`
    WITH days AS (
      SELECT date FROM site_stats_daily WHERE new_accounts IS NULL
      UNION
      SELECT (created_at AT TIME ZONE 'UTC')::date FROM users
    )
    INSERT INTO site_stats_daily (date, new_accounts, updated_at)
    SELECT days.date, count(users.created_at), now()
    FROM days
    LEFT JOIN users ON users.created_at >= days.date::timestamp AT TIME ZONE 'UTC'
      AND users.created_at < (days.date + 1)::timestamp AT TIME ZONE 'UTC'
    GROUP BY days.date
    ON CONFLICT (date) DO UPDATE
      SET new_accounts = EXCLUDED.new_accounts, updated_at = now()
      WHERE site_stats_daily.new_accounts IS NULL`;
  return { plays, newAccounts };
}
