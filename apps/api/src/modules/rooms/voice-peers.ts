import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { UserBlocks } from '../users/user-blocks.service.js';
import { RealtimeChannel } from './realtime-channel.js';
import { activeMember } from './room-departures.js';
import { VoiceSeats } from './voice-seats.js';

@Injectable()
export class VoicePeers {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly seats: VoiceSeats,
    private readonly blocks: UserBlocks,
    private readonly realtime: RealtimeChannel,
  ) {}

  async allowed(userId: string, seated: string[]): Promise<string[]> {
    const blocked = await this.blocks.blockedEitherWayAmong(userId, seated);
    return seated.filter((memberId) => memberId !== userId && !blocked.has(memberId));
  }

  async pairChanged(userId: string, memberId: string): Promise<void> {
    const shared = await this.prisma.roomMember.findMany({
      where: {
        userId,
        ...activeMember,
        room: { members: { some: { userId: memberId, ...activeMember } } },
      },
      orderBy: { roomId: 'asc' },
      select: { roomId: true },
    });
    for (const { roomId } of shared) {
      const seated = await this.seats.seated(roomId);
      if (!seated.includes(userId) || !seated.includes(memberId)) continue;
      for (const member of [userId, memberId]) {
        await this.realtime.publish({
          v: 1,
          type: 'voice-peers-changed',
          roomId,
          memberId: member,
          peers: await this.allowed(member, seated),
        });
      }
    }
  }
}
