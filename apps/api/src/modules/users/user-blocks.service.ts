import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@wgp/db';
import { AppError } from '../../common/errors.js';
import { type RateLimit, RateLimiter } from '../../common/rate-limiter.js';

export const blockLimit = 500;
const blockRate: RateLimit = { name: 'user-block', max: 30, windowSeconds: 3600 };

export interface BlockedPlayer {
  memberId: string;
  chatName: string | null;
}

export const notBlockedEitherWay = (userId: string) =>
  ({
    blocks: { none: { blockedUserId: userId } },
    blockedBy: { none: { userId } },
  }) satisfies Prisma.UserWhereInput;

export const blockedEitherWay = (userId: string) =>
  ({
    OR: [{ blocks: { some: { blockedUserId: userId } } }, { blockedBy: { some: { userId } } }],
  }) satisfies Prisma.UserWhereInput;

@Injectable()
export class UserBlocks {
  private readonly logger = new Logger('Rooms');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly rateLimiter: RateLimiter,
  ) {}

  async list(userId: string): Promise<BlockedPlayer[]> {
    const rows = await this.prisma.userBlock.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { blockedUserId: 'asc' }],
      select: { blockedUserId: true, blockedUser: { select: { chatName: true } } },
    });
    return rows.map((row) => ({ memberId: row.blockedUserId, chatName: row.blockedUser.chatName }));
  }

  async blockedAmong(userId: string, memberIds: string[]): Promise<Set<string>> {
    const rows = await this.prisma.userBlock.findMany({
      where: { userId, blockedUserId: { in: memberIds } },
      select: { blockedUserId: true },
    });
    return new Set(rows.map((row) => row.blockedUserId));
  }

  async blockedEitherWayAmong(userId: string, memberIds: string[]): Promise<Set<string>> {
    const rows = await this.prisma.userBlock.findMany({
      where: {
        OR: [
          { userId, blockedUserId: { in: memberIds } },
          { blockedUserId: userId, userId: { in: memberIds } },
        ],
      },
      select: { userId: true, blockedUserId: true },
    });
    return new Set(rows.map((row) => (row.userId === userId ? row.blockedUserId : row.userId)));
  }

  async block(userId: string, memberId: string): Promise<boolean> {
    if (memberId === userId) {
      throw new AppError('VALIDATION_FAILED', 'You cannot block yourself', [
        { field: 'memberId', message: 'memberId must not be you' },
      ]);
    }
    await this.rateLimiter.hit(blockRate, userId);
    const blocked = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const key = { userId_blockedUserId: { userId, blockedUserId: memberId } };
      if (await tx.userBlock.findUnique({ where: key, select: { userId: true } })) return false;
      const [shared] = await tx.$queryRaw<{ shared: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM room_members mine
          JOIN room_members theirs ON theirs.room_id = mine.room_id
          WHERE mine.user_id = ${userId}::uuid AND theirs.user_id = ${memberId}::uuid
        ) AS shared`;
      if (!shared?.shared) throw new AppError('REPORT_TARGET_NOT_FOUND', 'Nobody to block there');
      if ((await tx.userBlock.count({ where: { userId } })) >= blockLimit) {
        throw new AppError('BLOCK_LIMIT_REACHED', `You can block up to ${blockLimit} players`);
      }
      await tx.userBlock.create({ data: { userId, blockedUserId: memberId } });
      return true;
    });
    if (blocked) this.logger.log({ event: 'room-action', userId, action: 'block' });
    return blocked;
  }

  async unblock(userId: string, memberId: string): Promise<boolean> {
    const { count } = await this.prisma.userBlock.deleteMany({
      where: { userId, blockedUserId: memberId },
    });
    if (count > 0) this.logger.log({ event: 'room-action', userId, action: 'unblock' });
    return count > 0;
  }
}
