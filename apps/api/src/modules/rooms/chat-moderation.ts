import { Injectable } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { RealtimeChannel } from './realtime-channel.js';

export interface HiddenMessage {
  id: string;
  roomId: string;
  userId: string;
}

@Injectable()
export class ChatModeration {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: Clock,
    private readonly realtime: RealtimeChannel,
  ) {}

  author(db: Prisma.TransactionClient, messageId: string): Promise<{ userId: string } | null> {
    return db.chatMessage.findUnique({ where: { id: messageId }, select: { userId: true } });
  }

  hide(db: Prisma.TransactionClient, messageIds: string[]): Promise<HiddenMessage[]> {
    return db.chatMessage.updateManyAndReturn({
      where: { id: { in: messageIds }, hiddenAt: null },
      data: { hiddenAt: this.clock.now() },
      select: { id: true, roomId: true, userId: true },
    });
  }

  async announce(hidden: HiddenMessage[]): Promise<void> {
    for (const { id, roomId } of hidden) {
      await this.realtime.publish({ v: 1, type: 'message-hidden', roomId, messageId: id });
    }
  }

  async hiddenAmong(messageIds: string[]): Promise<Set<string>> {
    const rows = await this.prisma.chatMessage.findMany({
      where: { id: { in: messageIds }, hiddenAt: { not: null } },
      select: { id: true },
    });
    return new Set(rows.map(({ id }) => id));
  }
}
