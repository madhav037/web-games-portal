import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Counter, metricNames, Registry } from '@wgp/observability';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { type RateLimit, RateLimiter } from '../../common/rate-limiter.js';
import { insertWithFreshCode, normaliseShortCode } from '../../common/short-code.js';
import { UsersService } from '../users/users.service.js';
import type {
  AcceptedFriendLinkDto,
  CreatedFriendLinkDto,
  FriendDto,
  FriendLinkDto,
  FriendListDto,
} from './friend.dto.js';

const linkLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const friendLimit = 200;
const linkLimit: RateLimit = { name: 'friend-link', max: 20, windowSeconds: 24 * 3600 };
const readLimit: RateLimit = { name: 'friend-link-read', max: 60, windowSeconds: 3600 };
const answerLimit: RateLimit = { name: 'friend-answer', max: 30, windowSeconds: 3600 };

type FriendAction = 'link-created' | 'link-cancelled' | 'accepted' | 'declined' | 'removed';

const linkNotFound = () => new AppError('FRIEND_LINK_NOT_FOUND', 'This link no longer works');
const ownLink = () => new AppError('VALIDATION_FAILED', 'This is your own Friend link');
const chatNameRequired = () => new AppError('CHAT_NAME_REQUIRED', 'Pick a chat name first');

const pair = (one: string, other: string) =>
  one < other ? { userAId: one, userBId: other } : { userAId: other, userBId: one };

const friend = (friendId: string, chatName: string): FriendDto => ({
  friendId,
  chatName,
  presence: { state: 'none' },
});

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
    if (!(await this.users.chatName(userId))) throw chatNameRequired();
    await this.rateLimiter.hit(linkLimit, userId);
    const expiresAt = new Date(this.clock.now().getTime() + linkLifetimeMs);
    const { code } = await insertWithFreshCode((code) =>
      this.prisma.friendLink.create({ data: { code, userId, expiresAt }, select: { code: true } }),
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
    const { link, fromChatName } = await this.openLink(typedCode);
    return {
      fromChatName,
      own: link.userId === userId,
      alreadyFriends: link.userId !== userId && (await this.areFriends(userId, link.userId)),
      expiresAt: link.expiresAt,
    };
  }

  async accept(userId: string, typedCode: string): Promise<AcceptedFriendLinkDto> {
    await this.rateLimiter.hit(answerLimit, userId);
    const { link, fromChatName } = await this.openLink(typedCode);
    if (link.userId === userId) throw ownLink();
    if (!(await this.users.chatName(userId))) throw chatNameRequired();
    const sender = friend(link.userId, fromChatName);
    if (await this.areFriends(userId, link.userId)) return { friend: sender };
    await this.prisma.$transaction(async (tx) => {
      const used = await tx.friendLink.deleteMany({
        where: { id: link.id, expiresAt: { gt: this.clock.now() } },
      });
      if (used.count === 0) throw linkNotFound();
      const both = [userId, link.userId].sort();
      await tx.$queryRaw`SELECT id FROM users WHERE id = ANY(${both}::uuid[]) ORDER BY id FOR UPDATE`;
      for (const id of both) {
        const count = await tx.friendship.count({
          where: { OR: [{ userAId: id }, { userBId: id }] },
        });
        if (count >= friendLimit) {
          throw new AppError('FRIEND_LIMIT_REACHED', 'One of you already has 200 friends');
        }
      }
      await tx.friendship.createMany({
        data: [pair(userId, link.userId)],
        skipDuplicates: true,
      });
    });
    this.record(userId, 'accepted');
    return { friend: sender };
  }

  async decline(userId: string, typedCode: string): Promise<void> {
    await this.rateLimiter.hit(answerLimit, userId);
    const { link } = await this.openLink(typedCode);
    if (link.userId === userId) throw ownLink();
    const { count } = await this.prisma.friendLink.deleteMany({ where: { id: link.id } });
    if (count === 0) throw linkNotFound();
    this.record(userId, 'declined');
  }

  async remove(userId: string, friendId: string): Promise<void> {
    await this.rateLimiter.hit(answerLimit, userId);
    const { count } = await this.prisma.friendship.deleteMany({ where: pair(userId, friendId) });
    if (count > 0) this.record(userId, 'removed');
  }

  async list(userId: string): Promise<FriendListDto> {
    const rows = await this.prisma.friendship.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }] },
      select: { userAId: true, userBId: true },
    });
    const ids = rows.map((row) => (row.userAId === userId ? row.userBId : row.userAId));
    const names = await this.users.chatNames(ids);
    return {
      showPresence: true,
      friends: [...names]
        .map(([friendId, chatName]) => friend(friendId, chatName))
        .sort((a, b) => a.chatName.localeCompare(b.chatName, 'en', { sensitivity: 'base' })),
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }

  private async openLink(typedCode: string) {
    const code = normaliseShortCode(typedCode);
    const link = code
      ? await this.prisma.friendLink.findFirst({
          where: { code, expiresAt: { gt: this.clock.now() } },
          select: { id: true, userId: true, expiresAt: true },
        })
      : null;
    const fromChatName = link ? await this.users.chatName(link.userId) : null;
    if (!link || !fromChatName) throw linkNotFound();
    return { link, fromChatName };
  }

  private linkUrl(code: string): string {
    return new URL(`/f/${code}`, this.env.WEB_ORIGIN).href;
  }

  private async areFriends(one: string, other: string): Promise<boolean> {
    return (await this.prisma.friendship.count({ where: pair(one, other) })) > 0;
  }

  private record(userId: string, action: FriendAction): void {
    this.logger.log({ event: 'friend-action', userId, action });
    this.actions.inc({ action });
  }
}
