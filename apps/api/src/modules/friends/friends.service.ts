import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Counter, metricNames, Registry } from '@wgp/observability';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { writeForLiveAccount } from '../../common/live-account.js';
import { type RateLimit, RateLimiter } from '../../common/rate-limiter.js';
import { insertWithFreshCode, normaliseShortCode } from '../../common/short-code.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import type { RealtimeTicketDto } from '../rooms/room.dto.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { VoicePeers } from '../rooms/voice-peers.js';
import { ChatAccessService } from '../users/chat-access.service.js';
import { UserBlocks } from '../users/user-blocks.service.js';
import { UsersService } from '../users/users.service.js';
import type {
  AcceptedFriendLinkDto,
  CreatedFriendLinkDto,
  FriendDto,
  FriendLinkDto,
  FriendListDto,
  PresenceDto,
} from './friend.dto.js';
import { friendPair } from './friend-pair.js';
import { FriendPresence, presenceRank } from './friend-presence.js';

const linkLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const friendLimit = 200;
const linkLimit: RateLimit = { name: 'friend-link', max: 20, windowSeconds: 24 * 3600 };
const readLimit: RateLimit = { name: 'friend-link-read', max: 60, windowSeconds: 3600 };
const answerLimit: RateLimit = { name: 'friend-answer', max: 30, windowSeconds: 3600 };

type FriendAction =
  'link-created' | 'link-cancelled' | 'accepted' | 'declined' | 'removed' | 'show-presence';

const linkNotFound = () => new AppError('FRIEND_LINK_NOT_FOUND', 'This link no longer works');
const ownLink = () => new AppError('VALIDATION_FAILED', 'This is your own Friend link');
const chatNameRequired = () => new AppError('CHAT_NAME_REQUIRED', 'Pick a chat name first');

const friend = (
  friendId: string,
  chatName: string,
  presence: PresenceDto = { state: 'none' },
): FriendDto => ({ friendId, chatName, presence });

@Injectable()
export class FriendsService implements OnModuleDestroy {
  private readonly logger = new Logger('Friends');
  private readonly actions: Counter<'action'>;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly users: UsersService,
    private readonly env: Env,
    private readonly clock: Clock,
    private readonly rateLimiter: RateLimiter,
    private readonly presence: FriendPresence,
    private readonly rooms: RoomsService,
    private readonly realtime: RealtimeChannel,
    private readonly blocks: UserBlocks,
    private readonly chatAccess: ChatAccessService,
    private readonly voicePeers: VoicePeers,
    registry: Registry,
  ) {
    this.actions = new Counter({
      name: metricNames.friendActions,
      help: 'Friend actions, by action',
      labelNames: ['action'],
      registers: [registry],
    });
  }

  async createLink(userId: string): Promise<CreatedFriendLinkDto> {
    await this.chatAccess.ensureChatAllowed(userId);
    if (!(await this.users.chatName(userId))) throw chatNameRequired();
    await this.rateLimiter.hit(linkLimit, userId);
    const expiresAt = new Date(this.clock.now().getTime() + linkLifetimeMs);
    const { code } = await insertWithFreshCode((code) =>
      writeForLiveAccount(this.prisma, userId, (db) =>
        db.friendLink.create({ data: { code, userId, expiresAt }, select: { code: true } }),
      ),
    );
    this.record(userId, 'link-created');
    return { code, url: this.linkUrl(code), expiresAt };
  }

  async openLinks(userId: string): Promise<CreatedFriendLinkDto[]> {
    const links = await this.prisma.friendLink.findMany({
      where: { userId, expiresAt: { gt: this.clock.now() } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { code: true, expiresAt: true },
    });
    return links.map(({ code, expiresAt }) => ({ code, url: this.linkUrl(code), expiresAt }));
  }

  async cancelLink(userId: string, typedCode: string): Promise<void> {
    const code = normaliseShortCode(typedCode);
    if (!code) return;
    const { count } = await this.prisma.friendLink.deleteMany({ where: { code, userId } });
    if (count > 0) this.record(userId, 'link-cancelled');
  }

  async readLink(userId: string, typedCode: string): Promise<FriendLinkDto> {
    await this.rateLimiter.hit(readLimit, userId);
    const { link, fromChatName } = await this.openLink(userId, typedCode);
    return {
      fromChatName,
      own: link.userId === userId,
      alreadyFriends:
        link.userId !== userId && (await this.presence.areFriends(userId, link.userId)),
      expiresAt: link.expiresAt,
    };
  }

  async accept(userId: string, typedCode: string): Promise<AcceptedFriendLinkDto> {
    await this.rateLimiter.hit(answerLimit, userId);
    await this.chatAccess.ensureChatAllowed(userId);
    const { link, fromChatName } = await this.openLink(userId, typedCode);
    if (link.userId === userId) throw ownLink();
    if (!(await this.users.chatName(userId))) throw chatNameRequired();
    const sender = friend(link.userId, fromChatName);
    if (await this.presence.areFriends(userId, link.userId)) return { friend: sender };
    await this.prisma.$transaction(async (tx) => {
      const used = await tx.friendLink.deleteMany({
        where: { id: link.id, expiresAt: { gt: this.clock.now() } },
      });
      if (used.count === 0) throw linkNotFound();
      const both = [userId, link.userId].sort();
      const live = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE id = ANY(${both}::uuid[]) AND deleted_at IS NULL
        ORDER BY id FOR UPDATE`;
      if (!live.some(({ id }) => id === userId)) {
        throw new AppError('NOT_SIGNED_IN', 'Not signed in');
      }
      if (live.length < both.length) throw linkNotFound();
      if (await this.blocks.isBlockedEitherWay(userId, link.userId, tx)) throw linkNotFound();
      for (const id of both) {
        const count = await tx.friendship.count({
          where: { OR: [{ userAId: id }, { userBId: id }] },
        });
        if (count >= friendLimit) {
          throw new AppError('FRIEND_LIMIT_REACHED', 'One of you already has 200 friends');
        }
      }
      await tx.friendship.createMany({
        data: [friendPair(userId, link.userId)],
        skipDuplicates: true,
      });
    });
    this.record(userId, 'accepted');
    const [accepter, presences] = await Promise.all([
      this.users.chatName(userId),
      this.presence.of([userId, link.userId]),
    ]);
    await this.realtime.publishToUsers({
      v: 1,
      type: 'friend-added',
      to: [userId],
      friend: friend(link.userId, fromChatName, presences.get(link.userId)),
    });
    if (accepter) {
      await this.realtime.publishToUsers({
        v: 1,
        type: 'friend-added',
        to: [link.userId],
        friend: friend(userId, accepter, presences.get(userId)),
      });
    }
    return { friend: sender };
  }

  async decline(userId: string, typedCode: string, block: boolean): Promise<void> {
    await this.rateLimiter.hit(answerLimit, userId);
    const { link } = await this.openLink(userId, typedCode);
    if (link.userId === userId) throw ownLink();
    if (block && (await this.blocks.blockLinkSender(userId, link.userId))) {
      await this.voicePeers.pairChanged(userId, link.userId);
    }
    const { count } = await this.prisma.friendLink.deleteMany({ where: { id: link.id } });
    if (count === 0) throw linkNotFound();
    this.record(userId, 'declined');
  }

  async remove(userId: string, friendId: string): Promise<void> {
    await this.rateLimiter.hit(answerLimit, userId);
    const { count } = await this.prisma.friendship.deleteMany({
      where: friendPair(userId, friendId),
    });
    if (count === 0) return;
    this.record(userId, 'removed');
    for (const [to, gone] of [
      [userId, friendId],
      [friendId, userId],
    ]) {
      await this.realtime.publishToUsers({
        v: 1,
        type: 'friend-removed',
        to: [to],
        friendId: gone,
      });
    }
  }

  async list(userId: string): Promise<FriendListDto> {
    const ids = await this.presence.friendIds(userId);
    const [names, presences, showPresence] = await Promise.all([
      this.users.chatNames(ids),
      this.presence.of(ids),
      this.users.showsPresence(userId),
    ]);
    return {
      showPresence,
      friends: [...names]
        .map(([friendId, chatName]) => friend(friendId, chatName, presences.get(friendId)))
        .sort(
          (a, b) =>
            presenceRank(a.presence) - presenceRank(b.presence) ||
            a.chatName.localeCompare(b.chatName, 'en', { sensitivity: 'base' }),
        ),
    };
  }

  async setPresence(userId: string, roomCode?: string): Promise<void> {
    if (roomCode === undefined) return this.presence.signal(userId, 'online');
    const gameId = await this.rooms.memberGameId(userId, roomCode);
    if (gameId) await this.presence.signal(userId, 'in-room', gameId);
  }

  async setShowPresence(userId: string, show: boolean): Promise<void> {
    await this.users.setShowPresence(userId, show);
    if (!show) await this.presence.hide(userId);
    this.record(userId, 'show-presence');
  }

  async ticket(userId: string): Promise<RealtimeTicketDto> {
    const ticket = await this.realtime.issueTicket({ userId });
    return { ticket, url: this.env.REALTIME_PUBLIC_URL };
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }

  private async openLink(userId: string, typedCode: string) {
    const code = normaliseShortCode(typedCode);
    const link = code
      ? await this.prisma.friendLink.findFirst({
          where: { code, expiresAt: { gt: this.clock.now() } },
          select: { id: true, userId: true, expiresAt: true },
        })
      : null;
    const fromChatName = link ? await this.users.chatName(link.userId) : null;
    if (!link || !fromChatName) throw linkNotFound();
    if (link.userId !== userId && (await this.blocks.isBlockedEitherWay(userId, link.userId))) {
      throw linkNotFound();
    }
    return { link, fromChatName };
  }

  private linkUrl(code: string): string {
    return new URL(`/f/${code}`, this.env.WEB_ORIGIN).href;
  }

  private record(userId: string, action: FriendAction): void {
    this.logger.log({ event: 'friend-action', userId, action });
    this.actions.inc({ action });
  }
}
