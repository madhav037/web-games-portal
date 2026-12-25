import type { PrismaClient } from '@wgp/db';

export const playEventsRetentionMs = 30 * 24 * 60 * 60 * 1000;

export async function deleteOldPlayEvents(
  prisma: PrismaClient,
  now: Date,
  batchSize = 5_000,
): Promise<void> {
  const cutoff = new Date(now.getTime() - playEventsRetentionMs);
  let deleted: number;
  do {
    deleted = await prisma.$executeRaw`
      DELETE FROM play_events
      WHERE id IN (SELECT id FROM play_events WHERE ts < ${cutoff} ORDER BY ts LIMIT ${batchSize})`;
  } while (deleted === batchSize);
}
