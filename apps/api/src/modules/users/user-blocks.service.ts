import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { AppError } from '../../common/errors.js';
import { type RateLimit, RateLimiter } from '../../common/rate-limiter.js';
import { friendPair } from '../friends/friend-pair.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { invitesKey } from '../rooms/room-invite-keys.js';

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
    private readonly redis: Redis,
    private readonly realtime: RealtimeChannel,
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

  block(userId: string, memberId: string): Promise<boolean> {
    return this.blockAccount(userId, memberId, true);
  }

  blockLinkSender(userId: string, senderId: string): Promise<boolean> {
    return this.blockAccount(userId, senderId, false);
  }

  async isBlockedEitherWay(
    one: string,
    other: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const count = await db.userBlock.count({
      where: {
        OR: [
          { userId: one, blockedUserId: other },
          { userId: other, blockedUserId: one },
        ],
      },
    });
    return count > 0;
  }

  private async blockAccount(
    userId: string,
    memberId: string,
    needsContact: boolean,
  ): Promise<boolean> {
    if (memberId === userId) {
      throw new AppError('VALIDATION_FAILED', 'You cannot block yourself', [
        { field: 'memberId', message: 'memberId must not be you' },
      ]);
    }
    await this.rateLimiter.hit(blockRate, userId);
    const outcome = await this.prisma.$transaction(async (tx) => {
      const live = await tx.$queryRaw<unknown[]>`
        SELECT id FROM users WHERE id = ${userId}::uuid AND deleted_at IS NULL FOR UPDATE`;
      if (live.length === 0) throw new AppError('NOT_SIGNED_IN', 'Not signed in');
      const key = { userId_blockedUserId: { userId, blockedUserId: memberId } };
      if (await tx.userBlock.findUnique({ where: key, select: { userId: true } })) return null;
      const { count } = await tx.friendship.deleteMany({ where: friendPair(userId, memberId) });
      const wereFriends = count > 0;
      if (needsContact && !wereFriends && !(await this.sharedRoom(tx, userId, memberId))) {
        throw new AppError('REPORT_TARGET_NOT_FOUND', 'Nobody to block there');
      }
      if ((await tx.userBlock.count({ where: { userId } })) >= blockLimit) {
        throw new AppError('BLOCK_LIMIT_REACHED', `You can block up to ${blockLimit} players`);
      }
      await tx.userBlock.create({ data: { userId, blockedUserId: memberId } });
      return { wereFriends };
    });
    if (!outcome) return false;
    this.logger.log({ event: 'room-action', userId, action: 'block' });
    await this.dropInvitesBetween(userId, memberId);
    if (!outcome.wereFriends) return true;
    for (const [to, gone] of [
      [userId, memberId],
      [memberId, userId],
    ] as const) {
      await this.realtime.publishToUsers({
        v: 1,
        type: 'friend-removed',
        to: [to],
        friendId: gone,
      });
    }
    return true;
  }

  private async sharedRoom(tx: Prisma.TransactionClient, userId: string, memberId: string) {
    const [row] = await tx.$queryRaw<{ shared: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM room_members mine
        JOIN room_members theirs ON theirs.room_id = mine.room_id
        WHERE mine.user_id = ${userId}::uuid AND theirs.user_id = ${memberId}::uuid
      ) AS shared`;
    return row?.shared === true;
  }

  private async dropInvitesBetween(one: string, other: string): Promise<void> {
    for (const [invitee, inviter] of [
      [one, other],
      [other, one],
    ] as const) {
      const key = invitesKey(invitee);
      const members = (await this.redis.zrange(key, 0, -1)).filter((member) =>
        member.endsWith(`:${inviter}`),
      );
      if (members.length > 0) await this.redis.zrem(key, ...members);
    }
  }

  async unblock(userId: string, memberId: string): Promise<boolean> {
    const { count } = await this.prisma.userBlock.deleteMany({
      where: { userId, blockedUserId: memberId },
    });
    if (count > 0) this.logger.log({ event: 'room-action', userId, action: 'unblock' });
    return count > 0;
  }
}
