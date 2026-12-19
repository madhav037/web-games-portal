import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { RealtimeChannel } from './realtime-channel.js';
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
    const after = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId}::uuid FOR UPDATE`;
      const left = await tx.roomMember.updateMany({
        where: { roomId, userId, ...activeMember },
        data: { leftAt: this.clock.now() },
      });
      if (left.count === 0) return 'not-member';
      const { ownerUserId, closedAt } = await tx.room.findUniqueOrThrow({
        where: { id: roomId },
        select: { ownerUserId: true, closedAt: true },
      });
      if (ownerUserId !== userId || closedAt) return null;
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
      return heir ? heir.userId : 'closed';
    });
    if (after === 'not-member') return false;
    await this.endVoice(roomId, userId);
    await this.realtime.publish({ v: 1, type: 'member-left', roomId, memberId: userId });
    if (after === 'closed') {
      await this.realtime.publish({ v: 1, type: 'room-closed', roomId });
    } else if (after) {
      await this.realtime.publish({ v: 1, type: 'owner-changed', roomId, ownerId: after });
    }
    return true;
  }

  async endVoice(roomId: string, userId: string): Promise<boolean> {
    if (!(await this.seats.release(roomId, userId))) return false;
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
}
