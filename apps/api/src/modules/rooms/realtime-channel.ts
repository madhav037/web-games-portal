import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import type { ChatMessageDto } from './room.dto.js';

export const roomEventsChannel = 'rooms:v1';
export const ticketSeconds = 60;

export type RoomEvent =
  | { v: 1; type: 'message'; roomId: string; message: ChatMessageDto; hiddenFrom: string[] }
  | {
      v: 1;
      type: 'member-joined' | 'member-left' | 'member-removed';
      roomId: string;
      memberId: string;
    }
  | {
      v: 1;
      type: 'voice-joined' | 'voice-peers-changed';
      roomId: string;
      memberId: string;
      peers: string[];
    }
  | { v: 1; type: 'voice-left'; roomId: string; memberId: string }
  | { v: 1; type: 'owner-changed'; roomId: string; ownerId: string }
  | { v: 1; type: 'message-hidden'; roomId: string; messageId: string }
  | { v: 1; type: 'room-closed'; roomId: string };

export interface TicketGrant {
  roomId: string;
  userId: string;
}

@Injectable()
export class RealtimeChannel implements OnModuleDestroy {
  private readonly logger = new Logger('Rooms');

  constructor(private readonly redis: Redis) {}

  async publish(event: RoomEvent): Promise<void> {
    try {
      await this.redis.publish(roomEventsChannel, JSON.stringify(event));
    } catch (error) {
      this.logger.warn({
        event: 'room-publish-failed',
        roomId: event.roomId,
        type: event.type,
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  async storeTicket(ticket: string, grant: TicketGrant): Promise<void> {
    await this.redis.set(`rooms:ticket:${ticket}`, JSON.stringify(grant), 'EX', ticketSeconds);
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
