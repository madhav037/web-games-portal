import { Injectable } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { AppError } from '../../common/errors.js';

const hourMs = 60 * 60 * 1000;
const strikeWindowMs = 180 * 24 * hourMs;

export type ChatAccessState = 'ok' | 'paused' | 'removed';
export type NextStrike = 'pause-24h' | 'pause-7d' | 'remove';

export interface ChatAccess {
  state: ChatAccessState;
  until: Date | null;
}

export interface ChatStanding {
  chatAccess: ChatAccess;
  strikes: { createdAt: Date }[];
  nextStrike: NextStrike;
}

const ladder: { step: NextStrike; pauseMs: number }[] = [
  { step: 'pause-24h', pauseMs: 24 * hourMs },
  { step: 'pause-7d', pauseMs: 7 * 24 * hourMs },
];

const rungFor = (strikesWithNew: number) => ladder[strikesWithNew - 1];

const nextStrikeAfter = (strikes: number): NextStrike => rungFor(strikes + 1)?.step ?? 'remove';

const sanctionColumns = { chatPausedUntil: true, chatRemovedAt: true } as const;

function chatAccessOf(
  user: { chatPausedUntil: Date | null; chatRemovedAt: Date | null } | null,
  now: Date,
): ChatAccess {
  if (user?.chatRemovedAt) return { state: 'removed', until: null };
  if (user?.chatPausedUntil && user.chatPausedUntil > now) {
    return { state: 'paused', until: user.chatPausedUntil };
  }
  return { state: 'ok', until: null };
}

const accountNotFound = () => new AppError('NOT_FOUND', 'No Account has that ID');

@Injectable()
export class ChatAccessService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: Clock,
  ) {}

  async standing(userId: string): Promise<ChatStanding> {
    const now = this.clock.now();
    const [user, strikes] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: sanctionColumns }),
      this.prisma.chatStrike.findMany({
        where: { userId, createdAt: { gt: this.windowStart(now) } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);
    return {
      chatAccess: chatAccessOf(user, now),
      strikes,
      nextStrike: nextStrikeAfter(strikes.length),
    };
  }

  async standings(
    userIds: string[],
  ): Promise<Map<string, { chatAccess: ChatAccess; strikes: number }>> {
    const now = this.clock.now();
    const [users, strikes] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, ...sanctionColumns },
      }),
      this.prisma.chatStrike.groupBy({
        by: ['userId'],
        where: { userId: { in: userIds }, createdAt: { gt: this.windowStart(now) } },
        _count: { _all: true },
      }),
    ]);
    const counts = new Map(strikes.map(({ userId, _count }) => [userId, _count._all]));
    return new Map(
      users.map((user) => [
        user.id,
        { chatAccess: chatAccessOf(user, now), strikes: counts.get(user.id) ?? 0 },
      ]),
    );
  }

  async access(userId: string): Promise<ChatAccess> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: sanctionColumns,
    });
    return chatAccessOf(user, this.clock.now());
  }

  async ensureChatAllowed(userId: string): Promise<void> {
    const { state, until } = await this.access(userId);
    if (state === 'ok') return;
    throw new AppError(
      'CHAT_SUSPENDED',
      state === 'paused' ? 'Chat is paused for this Account' : 'Chat is off for this Account',
      until ? [{ field: 'until', message: until.toISOString() }] : undefined,
    );
  }

  async strike(db: Prisma.TransactionClient, userId: string, adminUserId: string): Promise<void> {
    const now = this.clock.now();
    await db.chatStrike.create({ data: { userId, adminUserId, createdAt: now } });
    const strikes = await db.chatStrike.count({
      where: { userId, createdAt: { gt: this.windowStart(now) } },
    });
    const rung = rungFor(strikes);
    await db.user.update({
      where: { id: userId },
      data: rung
        ? { chatPausedUntil: new Date(now.getTime() + rung.pauseMs) }
        : { chatRemovedAt: now },
      select: { id: true },
    });
  }

  async remove(db: Prisma.TransactionClient, userId: string): Promise<boolean> {
    const { count } = await db.user.updateMany({
      where: { id: userId, chatRemovedAt: null },
      data: { chatRemovedAt: this.clock.now() },
    });
    return count > 0 || this.missing(db, userId);
  }

  async restore(db: Prisma.TransactionClient, userId: string): Promise<boolean> {
    const { count } = await db.user.updateMany({
      where: {
        id: userId,
        OR: [{ chatRemovedAt: { not: null } }, { chatPausedUntil: { gt: this.clock.now() } }],
      },
      data: { chatRemovedAt: null, chatPausedUntil: null },
    });
    return count > 0 || this.missing(db, userId);
  }

  async clearChatName(db: Prisma.TransactionClient, userId: string): Promise<boolean> {
    const { count } = await db.user.updateMany({
      where: { id: userId, chatName: { not: null } },
      data: { chatName: null },
    });
    return count > 0 || this.missing(db, userId);
  }

  private windowStart(now: Date): Date {
    return new Date(now.getTime() - strikeWindowMs);
  }

  private async missing(db: Prisma.TransactionClient, userId: string): Promise<false> {
    if ((await db.user.count({ where: { id: userId } })) === 0) throw accountNotFound();
    return false;
  }
}
