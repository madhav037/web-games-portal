import type { PrismaClient } from '@wgp/db';
import type { Redis } from 'ioredis';

const dayMs = 24 * 60 * 60 * 1000;

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export async function rollUpRoomStats(
  prisma: PrismaClient,
  redis: Redis,
  now: Date,
): Promise<void> {
  for (const day of [utcDay(now.getTime() - dayMs), utcDay(now.getTime())]) {
    const [joins, seconds] = await redis.mget(
      `stats:voice-joins:${day}`,
      `stats:voice-seconds:${day}`,
    );
    const voiceJoins = BigInt(joins ?? 0);
    const voiceMinutes = BigInt(seconds ?? 0) / 60n;
    await prisma.$executeRaw`
      WITH bounds AS (
        SELECT ${day}::date::timestamp AT TIME ZONE 'UTC' AS start,
          (${day}::date + 1)::timestamp AT TIME ZONE 'UTC' AS finish
      ), counts AS (
        SELECT
          (SELECT count(*) FROM rooms, bounds
            WHERE rooms.created_at >= bounds.start AND rooms.created_at < bounds.finish) AS rooms_created,
          (SELECT count(*) FROM chat_messages, bounds
            WHERE chat_messages.created_at >= bounds.start AND chat_messages.created_at < bounds.finish) AS messages_sent
      )
      INSERT INTO site_stats_daily (date, rooms_created, messages_sent, voice_joins, voice_minutes, updated_at)
      SELECT ${day}::date, counts.rooms_created, counts.messages_sent, ${voiceJoins}, ${voiceMinutes}, now()
      FROM counts
      ON CONFLICT (date) DO UPDATE
        SET rooms_created = greatest(site_stats_daily.rooms_created, EXCLUDED.rooms_created),
          messages_sent = greatest(site_stats_daily.messages_sent, EXCLUDED.messages_sent),
          voice_joins = greatest(site_stats_daily.voice_joins, EXCLUDED.voice_joins),
          voice_minutes = greatest(site_stats_daily.voice_minutes, EXCLUDED.voice_minutes),
          updated_at = now()
        WHERE site_stats_daily.rooms_created IS NULL OR site_stats_daily.messages_sent IS NULL
          OR site_stats_daily.voice_joins IS NULL OR site_stats_daily.voice_minutes IS NULL
          OR EXCLUDED.rooms_created > site_stats_daily.rooms_created
          OR EXCLUDED.messages_sent > site_stats_daily.messages_sent
          OR EXCLUDED.voice_joins > site_stats_daily.voice_joins
          OR EXCLUDED.voice_minutes > site_stats_daily.voice_minutes`;
  }
}
