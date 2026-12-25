import { Injectable } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { type RoomEvent, RealtimeChannel } from './realtime-channel.js';
import { VoiceSeats } from './voice-seats.js';

export const activeMember = { leftAt: null, removedAt: null };

@Injectable()
export class RoomDepartures {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: Clock,
    private readonly realtime: RealtimeChannel,
    private readonly seats: VoiceSeats,
  ) {}

  async leave(roomId: string, userId: string): Promise<boolean> {
    const events = await this.prisma.$transaction((tx) => this.depart(tx, roomId, userId));
    await this.announce(events);
    return events.length > 0;
  }

  async endVoice(roomId: string, userId: string, callId?: string): Promise<boolean> {
    if (!(await this.seats.release(roomId, userId, callId))) return false;
    await this.realtime.publish({ v: 1, type: 'voice-left', roomId, memberId: userId });
    return true;
  }

  async leaveAll(userId: string): Promise<void> {
    const rooms = await this.prisma.roomMember.findMany({
      where: { userId, ...activeMember },
      select: { roomId: true },
    });
    for (const { roomId } of rooms) await this.leave(roomId, userId);
  }

  async leaveAllWithin(tx: Prisma.TransactionClient, userId: string): Promise<RoomEvent[]> {
    const rooms = await tx.roomMember.findMany({
      where: { userId, ...activeMember },
      orderBy: { roomId: 'asc' },
      select: { roomId: true },
    });
    const events: RoomEvent[] = [];
    for (const { roomId } of rooms) events.push(...(await this.depart(tx, roomId, userId)));
    return events;
  }

  async announce(events: RoomEvent[]): Promise<void> {
    for (const event of events) {
      if (event.type === 'member-left') await this.endVoice(event.roomId, event.memberId);
      await this.realtime.publish(event);
    }
  }

  private async depart(
    tx: Prisma.TransactionClient,
    roomId: string,
    userId: string,
  ): Promise<RoomEvent[]> {
    await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId}::uuid FOR UPDATE`;
    const left = await tx.roomMember.updateMany({
      where: { roomId, userId, ...activeMember },
      data: { leftAt: this.clock.now() },
    });
    if (left.count === 0) return [];
    const events: RoomEvent[] = [{ v: 1, type: 'member-left', roomId, memberId: userId }];
    const { ownerUserId, closedAt } = await tx.room.findUniqueOrThrow({
      where: { id: roomId },
      select: { ownerUserId: true, closedAt: true },
    });
    if (ownerUserId !== userId || closedAt) return events;
    const heir = await tx.roomMember.findFirst({
      where: { roomId, ...activeMember },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: { userId: true },
    });
    await tx.room.update({
      where: { id: roomId },
      data: heir ? { ownerUserId: heir.userId } : { closedAt: this.clock.now() },
      select: { id: true },
    });
    events.push(
      heir
        ? { v: 1, type: 'owner-changed', roomId, ownerId: heir.userId }
        : { v: 1, type: 'room-closed', roomId },
    );
    return events;
  }
}
