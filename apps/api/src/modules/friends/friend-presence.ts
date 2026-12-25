import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { UsersService } from '../users/users.service.js';
import { friendPair } from './friend-pair.js';
import { type PresenceDto, type PresenceState, presenceStates } from './friend.dto.js';
import { presenceKey } from './friend-keys.js';

type Signal = Exclude<PresenceState, 'none'>;

const lifeSeconds: Record<Signal, number> = { 'in-room': 60, online: 60, playing: 600 };
const none: PresenceDto = { state: 'none' };

const signalScript = `
local held = redis.call('GET', KEYS[1])
if held then
  local read, live = pcall(cjson.decode, held)
  if read and type(live) == 'table' then
    local inRoom = live.state == 'in-room'
    if ARGV[3] == 'online' and (inRoom or live.state == 'playing') then
      return {0, held}
    end
    if ARGV[3] == 'playing' and inRoom and live.gameSlug == ARGV[4] then
      return {0, held}
    end
  end
end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
return {1, held}
`;

function parsePresence(raw: string | null): PresenceDto {
  if (raw === null) return none;
  try {
    const value = JSON.parse(raw) as PresenceDto;
    return presenceStates.includes(value.state) ? value : none;
  } catch {
    return none;
  }
}

export const presenceRank = (presence: PresenceDto) => presenceStates.indexOf(presence.state);

@Injectable()
export class FriendPresence implements OnModuleDestroy {
  private readonly logger = new Logger('Friends');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly env: Env,
    private readonly clock: Clock,
    private readonly users: UsersService,
    private readonly catalog: CatalogService,
    private readonly realtime: RealtimeChannel,
  ) {}

  async signal(userId: string, state: Signal, gameId?: string): Promise<void> {
    if (this.env.FRIEND_ROOMS !== 'on') return;
    try {
      if (!(await this.users.showsPresence(userId))) return;
      const [game] = gameId ? await this.catalog.activeGames([gameId]) : [];
      if (gameId && !game) return;
      const seconds = lifeSeconds[state];
      const presence: PresenceDto = {
        state,
        ...(game ? { gameSlug: game.slug, gameTitle: game.title } : {}),
        until: new Date(this.clock.now().getTime() + seconds * 1000).toISOString(),
      };
      const [taken, held] = (await this.redis.eval(
        signalScript,
        1,
        presenceKey(userId),
        JSON.stringify(presence),
        seconds,
        state,
        game?.slug ?? '',
      )) as [number, string | null];
      if (taken === 0) return;
      const previous = parsePresence(held);
      if (previous.state === presence.state && previous.gameSlug === presence.gameSlug) return;
      await this.publish(userId, presence);
    } catch (error) {
      this.logger.warn({
        event: 'presence-failed',
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  async hide(userId: string): Promise<void> {
    if ((await this.redis.del(presenceKey(userId))) > 0) await this.publish(userId, none);
  }

  async of(userIds: string[]): Promise<Map<string, PresenceDto>> {
    if (userIds.length === 0) return new Map();
    const raws = await this.redis.mget(userIds.map(presenceKey)).catch(() => []);
    return new Map(userIds.map((id, index) => [id, parsePresence(raws[index] ?? null)]));
  }

  async friendIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.friendship.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }] },
      select: { userAId: true, userBId: true },
    });
    return rows.map((row) => (row.userAId === userId ? row.userBId : row.userAId));
  }

  async areFriends(one: string, other: string): Promise<boolean> {
    return (await this.prisma.friendship.count({ where: friendPair(one, other) })) > 0;
  }

  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
    await this.prisma.$disconnect();
  }

  private async publish(friendId: string, presence: PresenceDto): Promise<void> {
    await this.realtime.publishToUsers({
      v: 1,
      type: 'presence-changed',
      to: await this.friendIds(friendId),
      friendId,
      presence,
    });
  }
}
