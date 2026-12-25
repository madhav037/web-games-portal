import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { AppError } from '../../common/errors.js';
import { FriendErasure } from '../friends/friend-erasure.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { RoomDepartures } from '../rooms/room-departures.js';

export interface GoogleAccount {
  subject: string;
  email: string | undefined;
  emailVerified: boolean;
}

export type GoogleSignIn = { userId: string } | { refused: 'email-unverified' | 'age-required' };

@Injectable()
export class UsersService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: Clock,
    private readonly ratingTotals: RatingTotals,
    private readonly roomDepartures: RoomDepartures,
    private readonly friendErasure: FriendErasure,
    private readonly realtime: RealtimeChannel,
  ) {}

  async exists(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0;
  }

  async email(id: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { email: true } });
    return user?.email ?? null;
  }

  async chatName(id: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { chatName: true } });
    return user?.chatName ?? null;
  }

  async chatNames(ids: string[]): Promise<Map<string, string>> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, chatName: { not: null } },
      select: { id: true, chatName: true },
    });
    return new Map(users.flatMap(({ id, chatName }) => (chatName ? [[id, chatName]] : [])));
  }

  async showsPresence(id: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { showPresence: true },
    });
    return user?.showPresence ?? false;
  }

  async setShowPresence(id: string, showPresence: boolean): Promise<void> {
    await this.updateLive(id, { showPresence });
  }

  async setChatName(id: string, chatName: string): Promise<void> {
    await this.updateLive(id, { chatName });
  }

  private async updateLive(id: string, data: Prisma.UserUpdateManyMutationInput): Promise<void> {
    const { count } = await this.prisma.user.updateMany({ where: { id, deletedAt: null }, data });
    if (count === 0) throw new AppError('NOT_SIGNED_IN', 'Not signed in');
  }

  async isAdmin(id: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { id, role: 'admin', deletedAt: null } })) > 0;
  }

  async setRole(email: string, role: 'player' | 'admin'): Promise<string | null> {
    const id = await this.idOf(email);
    if (id) await this.prisma.user.update({ where: { id }, data: { role } });
    return id;
  }

  async idOf(email: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  async signInWithEmail(email: string, adultConfirmedAt: Date): Promise<string> {
    await this.prisma.user.createMany({
      data: [{ email, adultConfirmedAt }],
      skipDuplicates: true,
    });
    const { id } = await this.prisma.user.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    });
    await this.prisma.authIdentity.createMany({
      data: [{ userId: id, provider: 'email', providerUserId: email }],
      skipDuplicates: true,
    });
    return id;
  }

  async signInWithGoogle(
    { subject, email, emailVerified }: GoogleAccount,
    adultConfirmedAt: Date | null,
  ): Promise<GoogleSignIn> {
    const identity = { provider: 'google', providerUserId: subject } as const;
    const known = await this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: identity },
      select: { userId: true },
    });
    if (known) return { userId: known.userId };
    if (!email || !emailVerified) return { refused: 'email-unverified' };
    const address = email.toLowerCase();
    if (adultConfirmedAt) {
      await this.prisma.user.createMany({
        data: [{ email: address, adultConfirmedAt }],
        skipDuplicates: true,
      });
    }
    const existing = await this.prisma.user.findUnique({
      where: { email: address },
      select: { id: true },
    });
    if (!existing) return { refused: 'age-required' };
    await this.prisma.authIdentity.createMany({
      data: [{ userId: existing.id, ...identity }],
      skipDuplicates: true,
    });
    const linked = await this.prisma.authIdentity.findUniqueOrThrow({
      where: { provider_providerUserId: identity },
      select: { userId: true },
    });
    return { userId: linked.userId };
  }

  async erase(id: string): Promise<void> {
    const rated = await this.prisma.rating.findMany({
      where: { userId: id },
      select: { gameId: true },
    });
    await this.roomDepartures.leaveAll(id);
    await this.friendErasure.erase(id);
    const wroteIn = await this.prisma.chatMessage.groupBy({
      by: ['roomId'],
      where: { userId: id },
    });
    const now = this.clock.now();
    await this.prisma.$transaction([
      this.prisma.$queryRaw`select 1 from users where id = ${id}::uuid for update`,
      this.prisma.userBlock.deleteMany({ where: { OR: [{ userId: id }, { blockedUserId: id }] } }),
      this.prisma.friendship.deleteMany({ where: { OR: [{ userAId: id }, { userBId: id }] } }),
      this.prisma.friendLink.deleteMany({ where: { userId: id } }),
      this.prisma.chatStrike.deleteMany({ where: { userId: id } }),
      this.prisma.chatReport.updateMany({
        where: { reportedUserId: id, status: 'open' },
        data: { status: 'dismissed', resolvedAt: now },
      }),
      this.prisma.chatReport.updateMany({
        where: { reportedUserId: id },
        data: { evidence: Prisma.DbNull },
      }),
      this.prisma.$executeRaw`
        UPDATE chat_reports SET evidence = (
          SELECT COALESCE(jsonb_agg(line ORDER BY position), '[]'::jsonb)
          FROM jsonb_array_elements(evidence) WITH ORDINALITY AS lines(line, position)
          WHERE line->>'memberId' <> ${id}
        ), updated_at = ${now}
        WHERE evidence @> jsonb_build_array(jsonb_build_object('memberId', ${id}::text))`,
      this.prisma.chatMessage.deleteMany({ where: { userId: id } }),
      this.prisma.roomMember.deleteMany({ where: { userId: id } }),
      this.prisma.favorite.deleteMany({ where: { userId: id } }),
      this.prisma.rating.deleteMany({ where: { userId: id } }),
      this.prisma.playHistory.deleteMany({ where: { userId: id } }),
      this.prisma.authIdentity.deleteMany({ where: { userId: id } }),
      this.prisma.adminSecondFactor.deleteMany({ where: { userId: id } }),
      this.prisma.challenge.updateMany({
        where: { creatorUserId: id },
        data: { creatorUserId: null },
      }),
      this.prisma.user.update({
        where: { id },
        data: { email: null, chatName: null, role: 'player', deletedAt: now },
      }),
    ]);
    await this.ratingTotals.forget(rated.map(({ gameId }) => gameId));
    for (const { roomId } of wroteIn) {
      await this.realtime.publish({ v: 1, type: 'messages-erased', roomId, memberId: id });
    }
    await this.endConnections(id);
  }

  async endConnections(id: string): Promise<void> {
    await this.realtime.publishToUsers({ v: 1, type: 'account-closed', to: [id] });
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
