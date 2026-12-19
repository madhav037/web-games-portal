import type { PrismaClient } from '@wgp/db';

const retentionMs = 30 * 24 * 60 * 60 * 1000;

export async function deleteOldChat(
  prisma: PrismaClient,
  now: Date,
  batchSize = 5_000,
): Promise<void> {
  const cutoff = new Date(now.getTime() - retentionMs);
  let deleted: number;
  do {
    deleted = await prisma.$executeRaw`
      DELETE FROM chat_messages
      WHERE id IN (
        SELECT id FROM chat_messages WHERE created_at < ${cutoff} ORDER BY created_at LIMIT ${batchSize}
      )`;
  } while (deleted === batchSize);
  await prisma.$executeRaw`
    UPDATE rooms SET closed_at = ${now}, updated_at = ${now}
    WHERE closed_at IS NULL AND COALESCE(last_message_at, created_at) < ${cutoff}`;
  await prisma.$executeRaw`DELETE FROM rooms WHERE closed_at < ${cutoff}`;
  await prisma.$executeRaw`DELETE FROM friend_links WHERE expires_at <= ${now}`;
}
