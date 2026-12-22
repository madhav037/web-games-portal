import type { PrismaClient } from '@wgp/db';

const dayMs = 24 * 60 * 60 * 1000;
const lateEventsWindowMs = 10 * 60 * 1000;

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

function daysToRollUp(now: Date): string[] {
  const today = utcDay(now.getTime());
  const sinceMidnight = now.getTime() - Date.parse(today);
  return sinceMidnight < lateEventsWindowMs ? [utcDay(now.getTime() - dayMs), today] : [today];
}

export async function rollUpStats(prisma: PrismaClient, now: Date): Promise<void> {
  // shortcut: recounts the day from play_events every minute, move to Redis counters behind this job when the pre-launch k6 load test shows the query is too slow
  for (const day of daysToRollUp(now)) {
    await prisma.$executeRaw`
      INSERT INTO game_stats_daily (game_id, date, plays, minutes, swipe_plays, swipe_minutes, updated_at)
      SELECT
        game_id,
        ${day}::date,
        count(*) FILTER (WHERE type = 'play_start'),
        div(coalesce(sum(duration_ms) FILTER (WHERE type = 'play_time'), 0), 60000),
        count(*) FILTER (WHERE type = 'play_start' AND source = 'swipe'),
        div(coalesce(sum(duration_ms) FILTER (WHERE type = 'play_time' AND source = 'swipe'), 0), 60000),
        now()
      FROM play_events
      WHERE ts >= ${day}::date::timestamp AT TIME ZONE 'UTC'
        AND ts < (${day}::date + 1)::timestamp AT TIME ZONE 'UTC'
      GROUP BY game_id
      ON CONFLICT (game_id, date) DO UPDATE
        SET plays = EXCLUDED.plays,
          minutes = EXCLUDED.minutes,
          swipe_plays = EXCLUDED.swipe_plays,
          swipe_minutes = EXCLUDED.swipe_minutes,
          updated_at = now()
        WHERE (game_stats_daily.plays, game_stats_daily.minutes, game_stats_daily.swipe_plays, game_stats_daily.swipe_minutes)
          IS DISTINCT FROM (EXCLUDED.plays, EXCLUDED.minutes, EXCLUDED.swipe_plays, EXCLUDED.swipe_minutes)`;
  }
}
