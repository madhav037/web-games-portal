import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@wgp/db';
import type { Redis } from 'ioredis';
import { utcDay } from '../common/utc-day.js';
import { playEventsRetentionMs } from '../play-events-retention/delete-old-play-events.js';
import { rollUpSiteDay } from '../site-stats-rollup/roll-up-site-stats.js';
import { rollUpDay } from './roll-up-stats.js';

const unsettledDaysKey = 'stats:unsettled-days';
const dayOf = (mark: string) => mark.slice(0, 10);

export async function markLateDay(redis: Redis, ts: Date, now: Date): Promise<void> {
  const day = utcDay(ts.getTime());
  if (day < utcDay(now.getTime())) await redis.sadd(unsettledDaysKey, `${day} ${randomUUID()}`);
}

export async function settlePastDays(prisma: PrismaClient, redis: Redis, now: Date): Promise<void> {
  const today = utcDay(now.getTime());
  await redis.sadd(unsettledDaysKey, today);
  const marks = (await redis.smembers(unsettledDaysKey)).filter((mark) => dayOf(mark) < today);
  if (marks.length === 0) return;
  for (const day of new Set(marks.map(dayOf))) {
    if (Date.parse(day) < now.getTime() - playEventsRetentionMs) continue;
    await rollUpDay(prisma, day);
    await rollUpSiteDay(prisma, day);
  }
  await redis.srem(unsettledDaysKey, ...marks);
}
