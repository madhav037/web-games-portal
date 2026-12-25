import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';
import type { ChatMessageDto } from './room.dto.js';

export const roomEventsChannel = 'rooms:v1';
export const userEventsChannel = 'users:v1';
export const ticketSeconds = 60;

const ticketKey = (ticket: string) => `rooms:ticket:${ticket}`;
const heldTicketsKey = (userId: string) => `rooms:tickets:${userId}`;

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
  | { v: 1; type: 'voice-moved'; roomId: string; memberId: string; callId: string }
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
    if (event.type === 'member-left' || event.type === 'member-removed') {
      await this.voidTickets(event.memberId, event.roomId);
    }
    await this.send(roomEventsChannel, event, { roomId: event.roomId });
  }

  async publishToUsers(event: UserEvent): Promise<void> {
    if (event.type === 'account-closed') {
      for (const userId of event.to) await this.voidTickets(userId);
    }
    if (event.to.length > 0) await this.send(userEventsChannel, event, {});
  }

  async issueTicket(grant: TicketGrant): Promise<string> {
    const ticket = randomBytes(32).toString('base64url');
    const held = heldTicketsKey(grant.userId);
    await this.redis
      .multi()
      .set(ticketKey(ticket), JSON.stringify(grant), 'EX', ticketSeconds)
      .sadd(held, `${grant.roomId ?? ''}:${ticket}`)
      .expire(held, ticketSeconds)
      .exec();
    return ticket;
  }

  async voidTickets(userId: string, roomId?: string): Promise<void> {
    const held = heldTicketsKey(userId);
    try {
      const voided = (await this.redis.smembers(held)).filter(
        (entry) => roomId === undefined || entry.startsWith(`${roomId}:`),
      );
      if (voided.length === 0) return;
      await this.redis
        .multi()
        .srem(held, ...voided)
        .del(...voided.map((entry) => ticketKey(entry.slice(entry.indexOf(':') + 1))))
        .exec();
    } catch (error) {
      this.logger.warn({
        event: 'ticket-void-failed',
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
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
