import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Counter, metricNames, Registry } from '@wgp/observability';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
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

type FriendAction = 'link-created' | 'accepted';

const linkNotFound = () => new AppError('FRIEND_LINK_NOT_FOUND', 'This link no longer works');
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
    const expiresAt = new Date(this.clock.now().getTime() + linkLifetimeMs);
    const { code } = await insertWithFreshCode((code) =>
      this.prisma.friendLink.create({ data: { code, userId, expiresAt }, select: { code: true } }),
    );
    this.record(userId, 'link-created');
    return { code, url: new URL(`/f/${code}`, this.env.WEB_ORIGIN).href, expiresAt };
  }

  async readLink(userId: string, typedCode: string): Promise<FriendLinkDto> {
    const { link, fromChatName } = await this.openLink(typedCode);
    return {
      fromChatName,
      own: link.userId === userId,
      alreadyFriends: link.userId !== userId && (await this.areFriends(userId, link.userId)),
      expiresAt: link.expiresAt,
    };
  }

  async accept(userId: string, typedCode: string): Promise<AcceptedFriendLinkDto> {
    const { link, fromChatName } = await this.openLink(typedCode);
    if (link.userId === userId) {
      throw new AppError('VALIDATION_FAILED', 'This is your own Friend link');
    }
    if (!(await this.users.chatName(userId))) throw chatNameRequired();
    const sender = friend(link.userId, fromChatName);
    if (await this.areFriends(userId, link.userId)) return { friend: sender };
    await this.prisma.$transaction(async (tx) => {
      const used = await tx.friendLink.deleteMany({
        where: { id: link.id, expiresAt: { gt: this.clock.now() } },
      });
      if (used.count === 0) throw linkNotFound();
      await tx.friendship.createMany({
        data: [pair(userId, link.userId)],
        skipDuplicates: true,
      });
    });
    this.record(userId, 'accepted');
    return { friend: sender };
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

  private async areFriends(one: string, other: string): Promise<boolean> {
    return (await this.prisma.friendship.count({ where: pair(one, other) })) > 0;
  }

  private record(userId: string, action: FriendAction): void {
    this.logger.log({ event: 'friend-action', userId, action });
    this.actions.inc({ action });
  }
}
