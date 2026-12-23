import type { Prisma, PrismaClient } from '@wgp/db';
import { AppError } from './errors.js';

export function writeForLiveAccount<T>(
  prisma: PrismaClient,
  userId: string,
  write: (db: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (db) => {
    const live = await db.$queryRaw<unknown[]>`
      select 1 from users where id = ${userId}::uuid and deleted_at is null for share`;
    if (live.length === 0) throw new AppError('NOT_SIGNED_IN', 'Not signed in');
    return write(db);
  });
}
