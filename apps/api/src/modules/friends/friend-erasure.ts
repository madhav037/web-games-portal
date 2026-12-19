import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { invitesKey } from '../rooms/room-invite-keys.js';
import { presenceKey } from './friend-keys.js';

@Injectable()
export class FriendErasure {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly realtime: RealtimeChannel,
  ) {}

  async erase(userId: string): Promise<void> {
    const mine = { OR: [{ userAId: userId }, { userBId: userId }] };
    const [friendships] = await this.prisma.$transaction([
      this.prisma.friendship.findMany({ where: mine, select: { userAId: true, userBId: true } }),
      this.prisma.friendship.deleteMany({ where: mine }),
      this.prisma.friendLink.deleteMany({ where: { userId } }),
    ]);
    await this.redis.del(presenceKey(userId), invitesKey(userId));
    await this.realtime.publishToUsers({
      v: 1,
      type: 'friend-removed',
      to: friendships.map((row) => (row.userAId === userId ? row.userBId : row.userAId)),
      friendId: userId,
    });
  }
}
