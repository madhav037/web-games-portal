import type { PrismaClient } from '@wgp/db';

const dayMs = 24 * 60 * 60 * 1000;
const retentionMs = 30 * dayMs;
const recordMs = 180 * dayMs;

export async function deleteOldChat(
  prisma: PrismaClient,
  now: Date,
  batchSize = 5_000,
): Promise<string[]> {
  const cutoff = new Date(now.getTime() - retentionMs);
  const recordCutoff = new Date(now.getTime() - recordMs);
  const inBatches = async (step: () => Promise<number>) => {
    while ((await step()) === batchSize);
  };
  await inBatches(
    () => prisma.$executeRaw`
      DELETE FROM chat_messages
      WHERE id IN (
        SELECT id FROM chat_messages WHERE created_at < ${cutoff} ORDER BY created_at LIMIT ${batchSize}
      )`,
  );
  await inBatches(
    () => prisma.$executeRaw`
      UPDATE chat_reports SET evidence = NULL, updated_at = ${now}
      WHERE id IN (
        SELECT id FROM chat_reports
        WHERE status <> 'open' AND resolved_at < ${cutoff} AND evidence IS NOT NULL
        LIMIT ${batchSize}
      )`,
  );
  await inBatches(
    () => prisma.$executeRaw`
      DELETE FROM chat_reports
      WHERE id IN (
        SELECT id FROM chat_reports
        WHERE status <> 'open' AND resolved_at < ${recordCutoff}
        LIMIT ${batchSize}
      )`,
  );
  await inBatches(
    () => prisma.$executeRaw`
      DELETE FROM chat_strikes
      WHERE id IN (SELECT id FROM chat_strikes WHERE created_at < ${recordCutoff} LIMIT ${batchSize})`,
  );
  const closed = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE rooms SET closed_at = ${now}, updated_at = ${now}
    WHERE closed_at IS NULL AND COALESCE(last_message_at, created_at) < ${cutoff}
    RETURNING id::text`;
  await prisma.$executeRaw`DELETE FROM rooms WHERE closed_at < ${cutoff}`;
  await inBatches(
    () => prisma.$executeRaw`
      DELETE FROM friend_links
      WHERE id IN (SELECT id FROM friend_links WHERE expires_at <= ${now} LIMIT ${batchSize})`,
  );
  return closed.map(({ id }) => id);
}
