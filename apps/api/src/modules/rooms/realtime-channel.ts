import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';
import type { ChatMessageDto } from './room.dto.js';

export const roomEventsChannel = 'rooms:v1';
export const userEventsChannel = 'users:v1';
export const ticketSeconds = 60;

export type RoomEvent =
  | { v: 1; type: 'message'; roomId: string; message: ChatMessageDto; hiddenFrom: string[] }
  | {
      v: 1;
      type:
        'member-joined' | 'member-left' | 'member-removed' | 'member-renamed' | 'messages-erased';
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

export interface UserEvent {
  v: 1;
  type: string;
  to: string[];
  [field: string]: unknown;
}

export interface TicketGrant {
  roomId?: string;
  userId: string;
}

@Injectable()
export class RealtimeChannel implements OnModuleDestroy {
  private readonly logger = new Logger('Rooms');

  constructor(private readonly redis: Redis) {}

  async publish(event: RoomEvent): Promise<void> {
    await this.send(roomEventsChannel, event, { roomId: event.roomId });
  }

  async publishToUsers(event: UserEvent): Promise<void> {
    if (event.to.length > 0) await this.send(userEventsChannel, event, {});
  }

  async issueTicket(grant: TicketGrant): Promise<string> {
    const ticket = randomBytes(32).toString('base64url');
    await this.redis.set(`rooms:ticket:${ticket}`, JSON.stringify(grant), 'EX', ticketSeconds);
    return ticket;
  }

  private async send(
    channel: string,
    event: { type: string },
    fields: Record<string, string>,
  ): Promise<void> {
    try {
      await this.redis.publish(channel, JSON.stringify(event));
    } catch (error) {
      this.logger.warn({
        event: channel === roomEventsChannel ? 'room-publish-failed' : 'user-publish-failed',
        ...fields,
        type: event.type,
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
