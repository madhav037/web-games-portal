import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';
import { type RateLimit, RateLimiter } from '../../common/rate-limiter.js';
import { normaliseShortCode } from '../../common/short-code.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { FriendPresence } from '../friends/friend-presence.js';
import { ChatAccessService } from '../users/chat-access.service.js';
import { UsersService } from '../users/users.service.js';
import { RealtimeChannel } from './realtime-channel.js';
import type { RoomInviteDto } from './room.dto.js';

const inviteLifetimeMs = 10 * 60 * 1000;
const keptInvites = 20;
export const inviteLimit: RateLimit = { name: 'room-invite', max: 30, windowSeconds: 3600 };

export const roomInvitesKey = (userId: string) => `room-invites:${userId}`;

interface StoredInvite {
  roomId: string;
  inviterId: string;
  expiresAt: number;
}

interface InviteRoom {
  id: string;
  code: string;
  gameId: string;
}

@Injectable()
export class RoomInvites implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly clock: Clock,
    private readonly rateLimiter: RateLimiter,
    private readonly realtime: RealtimeChannel,
    private readonly friends: FriendPresence,
    private readonly users: UsersService,
    private readonly catalog: CatalogService,
    private readonly chatAccess: ChatAccessService,
  ) {}

  async send(inviterId: string, room: InviteRoom, friendId: string): Promise<boolean> {
    await this.rateLimiter.hit(inviteLimit, inviterId);
    if (
      friendId === inviterId ||
      !(await this.friends.areFriends(inviterId, friendId)) ||
      !(await this.hasChat(friendId))
    ) {
      return false;
    }
    const membership = await this.prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId: room.id, userId: friendId } },
      select: { leftAt: true, removedAt: true },
    });
    if (membership && (membership.removedAt !== null || membership.leftAt === null)) return false;
    const now = this.clock.now().getTime();
    if ((await this.stored(friendId, now)).some((one) => one.roomId === room.id)) return false;
    const expiresAt = now + inviteLifetimeMs;
    const key = roomInvitesKey(friendId);
    await this.redis
      .multi()
      .zremrangebyscore(key, '-inf', now)
      .zadd(key, expiresAt, `${room.id}:${inviterId}`)
      .zremrangebyrank(key, 0, -keptInvites - 1)
      .pexpire(key, inviteLifetimeMs)
      .exec();
    const [invite] = await this.describe(
      friendId,
      [{ roomId: room.id, inviterId, expiresAt }],
      new Map([[room.id, room]]),
    );
    if (invite) {
      await this.realtime.publishToUsers({ v: 1, type: 'room-invite', to: [friendId], invite });
    }
    return true;
  }

  async list(userId: string): Promise<RoomInviteDto[]> {
    const invites = await this.stored(userId, this.clock.now().getTime());
    if (invites.length === 0 || !(await this.hasChat(userId))) return [];
    const rooms = await this.prisma.room.findMany({
      where: { id: { in: [...new Set(invites.map((one) => one.roomId))] }, closedAt: null },
      select: { id: true, code: true, gameId: true },
    });
    return this.describe(userId, invites, new Map(rooms.map((room) => [room.id, room])));
  }

  async dismiss(userId: string, typedCode: string): Promise<void> {
    const code = normaliseShortCode(typedCode);
    const room = code
      ? await this.prisma.room.findUnique({ where: { code }, select: { id: true, code: true } })
      : null;
    if (room) await this.drop(userId, room);
  }

  async drop(userId: string, room: { id: string; code: string }): Promise<void> {
    const key = roomInvitesKey(userId);
    const members = (await this.redis.zrange(key, 0, -1)).filter((member) =>
      member.startsWith(`${room.id}:`),
    );
    if (members.length === 0 || (await this.redis.zrem(key, ...members)) === 0) return;
    await this.realtime.publishToUsers({
      v: 1,
      type: 'room-invite-gone',
      to: [userId],
      roomCode: room.code,
    });
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }

  private async hasChat(userId: string): Promise<boolean> {
    return (await this.chatAccess.access(userId)).state === 'ok';
  }

  private async stored(userId: string, now: number): Promise<StoredInvite[]> {
    const raw = await this.redis.zrange(
      roomInvitesKey(userId),
      `(${now}`,
      '+inf',
      'BYSCORE',
      'WITHSCORES',
    );
    const invites: StoredInvite[] = [];
    for (let index = 0; index < raw.length; index += 2) {
      const [roomId = '', inviterId = ''] = (raw[index] ?? '').split(':');
      invites.push({ roomId, inviterId, expiresAt: Number(raw[index + 1]) });
    }
    return invites;
  }

  private async describe(
    userId: string,
    invites: StoredInvite[],
    rooms: Map<string, InviteRoom>,
  ): Promise<RoomInviteDto[]> {
    const friendIds = new Set(await this.friends.friendIds(userId));
    const live = invites.filter((one) => rooms.has(one.roomId) && friendIds.has(one.inviterId));
    const [names, games] = await Promise.all([
      this.users.chatNames([...new Set(live.map((one) => one.inviterId))]),
      this.catalog.activeGamesById([...new Set([...rooms.values()].map((room) => room.gameId))]),
    ]);
    const newestPerRoom = new Map<string, RoomInviteDto>();
    for (const one of live.sort((a, b) => b.expiresAt - a.expiresAt)) {
      const room = rooms.get(one.roomId);
      const game = room && games.get(room.gameId);
      const fromChatName = names.get(one.inviterId);
      if (!room || !game || !fromChatName || newestPerRoom.has(room.id)) continue;
      newestPerRoom.set(room.id, {
        roomCode: room.code,
        gameSlug: game.slug,
        gameTitle: game.title,
        fromChatName,
        expiresAt: new Date(one.expiresAt),
      });
    }
    return [...newestPerRoom.values()];
  }
}
