import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { Counter, metricNames, Registry } from '@wgp/observability';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { writeForLiveAccount } from '../../common/live-account.js';
import { Page } from '../../common/page.js';
import { type RateLimit, RateLimiter } from '../../common/rate-limiter.js';
import { insertWithFreshCode, normaliseShortCode } from '../../common/short-code.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { type ChatReportEvidence, ReportsService } from '../reports/reports.service.js';
import { ChatAccessService } from '../users/chat-access.service.js';
import { blockedEitherWay, notBlockedEitherWay, UserBlocks } from '../users/user-blocks.service.js';
import { UsersService } from '../users/users.service.js';
import { IceServersProvider } from './ice-servers.js';
import { checkMessage, isSafeChatName } from './message-safety.js';
import { RealtimeChannel } from './realtime-channel.js';
import { activeMember, RoomDepartures } from './room-departures.js';
import { RoomInvites } from './room-invites.js';
import { VoicePeers } from './voice-peers.js';
import { seatSeconds, type VoiceCallRef, VoiceSeats } from './voice-seats.js';
import type {
  ChatMessageDto,
  CreateChatReportBody,
  CreatedRoomDto,
  ListChatMessagesQuery,
  RealtimeTicketDto,
  RoomDto,
  RoomInviteDto,
  RoomStatusDto,
  VoiceSeatDto,
} from './room.dto.js';

export const roomCapacity = 8;

const messageLimit: RateLimit = { name: 'room-message', max: 5, windowSeconds: 10 };
const creationLimit: RateLimit = { name: 'room-create', max: 10, windowSeconds: 3600 };
const joinLimit: RateLimit = { name: 'room-join', max: 30, windowSeconds: 3600 };
const reportLimit: RateLimit = { name: 'chat-report', max: 10, windowSeconds: 3600 };
const voiceJoinLimit: RateLimit = { name: 'voice-join', max: 20, windowSeconds: 3600 };
const evidenceLength = 20;

type RoomAction =
  'create' | 'join' | 'message' | 'leave' | 'remove' | 'invite' | 'voice-join' | 'voice-leave';

const roomNotFound = () => new AppError('ROOM_NOT_FOUND', 'Room not found');
const roomClosed = () => new AppError('ROOM_CLOSED', 'This room has closed');

const stateOf = ({ closedAt }: { closedAt: Date | null }) => (closedAt ? 'closed' : 'open');

@Injectable()
export class RoomsService implements OnModuleDestroy {
  private readonly logger = new Logger('Rooms');
  private readonly seatsGiven: Counter;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly users: UsersService,
    private readonly env: Env,
    private readonly clock: Clock,
    private readonly realtime: RealtimeChannel,
    private readonly rateLimiter: RateLimiter,
    private readonly departures: RoomDepartures,
    private readonly seats: VoiceSeats,
    private readonly reports: ReportsService,
    private readonly blocks: UserBlocks,
    private readonly iceServers: IceServersProvider,
    private readonly chatAccess: ChatAccessService,
    private readonly roomInvites: RoomInvites,
    private readonly voicePeers: VoicePeers,
    registry: Registry,
  ) {
    this.seatsGiven = new Counter({
      name: metricNames.voiceSeats,
      help: 'Voice seats given, renewals not counted',
      registers: [registry],
    });
  }

  async create(userId: string, gameSlug: string): Promise<CreatedRoomDto> {
    await this.chatAccess.ensureChatAllowed(userId);
    await this.rateLimiter.hit(creationLimit, userId);
    const gameId = await this.catalog.activeGameId(gameSlug);
    const room = await insertWithFreshCode((code) =>
      this.prisma.room.create({
        data: { code, gameId, ownerUserId: userId, members: { create: { userId } } },
        select: { id: true, code: true },
      }),
    );
    this.logAction(userId, room.id, 'create');
    return { code: room.code, url: new URL(`/r/${room.code}`, this.env.WEB_ORIGIN).href };
  }

  async read(typedCode: string): Promise<RoomDto> {
    const room = await this.find(typedCode);
    return {
      code: room.code,
      gameSlug: await this.catalog.gameSlug(room.gameId),
      status: stateOf(room),
    };
  }

  async status(userId: string, typedCode: string): Promise<RoomStatusDto> {
    const room = await this.find(typedCode);
    const [own, active, chatName, gameSlug, seated, chatAccess] = await Promise.all([
      this.prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId: room.id, userId } },
        select: { leftAt: true, removedAt: true },
      }),
      this.prisma.roomMember.findMany({
        where: { roomId: room.id, ...activeMember },
        orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
        select: { userId: true },
      }),
      this.users.chatName(userId),
      this.catalog.gameSlug(room.gameId),
      this.voiceOn ? this.seats.seated(room.id) : [],
      this.chatAccess.access(userId),
    ]);
    const member = own !== null && own.leftAt === null && own.removedAt === null;
    const ids = active.map((row) => row.userId);
    const [names, blocked] = member
      ? await Promise.all([this.users.chatNames(ids), this.blocks.blockedAmong(userId, ids)])
      : [new Map<string, string>(), new Set<string>()];
    return {
      code: room.code,
      gameSlug,
      status: stateOf(room),
      member,
      owner: room.ownerUserId === userId,
      removed: own?.removedAt != null,
      chatName,
      members: active.flatMap(({ userId: memberId }) => {
        const name = names.get(memberId);
        return name
          ? [
              {
                memberId,
                chatName: name,
                owner: memberId === room.ownerUserId,
                you: memberId === userId,
                blocked: blocked.has(memberId),
              },
            ]
          : [];
      }),
      voiceEnabled: this.voiceOn,
      voice: member ? seated : [],
      chatAccess,
    };
  }

  async join(userId: string, typedCode: string): Promise<RoomStatusDto> {
    const room = await this.find(typedCode);
    await this.chatAccess.ensureChatAllowed(userId);
    await this.rateLimiter.hit(joinLimit, userId);
    const joined = await this.prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ closed: boolean }[]>`
        SELECT closed_at IS NOT NULL AS closed FROM rooms WHERE id = ${room.id}::uuid FOR UPDATE`;
      const own = await tx.roomMember.findUnique({
        where: { roomId_userId: { roomId: room.id, userId } },
        select: { leftAt: true, removedAt: true },
      });
      if (own?.removedAt) throw new AppError('REMOVED_FROM_ROOM', 'Removed from this room');
      if (own && own.leftAt === null) return false;
      if (locked?.closed) throw roomClosed();
      if (!(await this.users.chatName(userId))) {
        throw new AppError('CHAT_NAME_REQUIRED', 'Pick a chat name first');
      }
      const members = await tx.roomMember.count({
        where: { roomId: room.id, ...activeMember },
      });
      if (members >= roomCapacity) throw new AppError('ROOM_FULL', 'This room is full');
      await tx.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId } },
        create: { roomId: room.id, userId },
        update: { leftAt: null, joinedAt: this.clock.now() },
      });
      return true;
    });
    if (joined) {
      this.logAction(userId, room.id, 'join');
      await this.realtime.publish({
        v: 1,
        type: 'member-joined',
        roomId: room.id,
        memberId: userId,
      });
    }
    await this.roomInvites.drop(userId, room);
    return this.status(userId, room.code);
  }

  async send(userId: string, typedCode: string, text: string): Promise<ChatMessageDto> {
    await this.chatAccess.ensureChatAllowed(userId);
    const room = await this.openMemberRoom(userId, typedCode);
    const chatName = await this.users.chatName(userId);
    if (!chatName) throw new AppError('CHAT_NAME_REQUIRED', 'Pick a chat name first');
    await this.rateLimiter.hit(messageLimit, userId);
    const checked = checkMessage(text);
    if ('refused' in checked) {
      throw new AppError('MESSAGE_BLOCKED', 'This message cannot be sent', [
        { field: 'body', message: checked.refused },
      ]);
    }
    const { body } = checked;
    const stored = await writeForLiveAccount(this.prisma, userId, async (db) => {
      const created = await db.chatMessage.create({
        data: { roomId: room.id, userId, body },
        select: { id: true, createdAt: true },
      });
      await db.room.update({
        where: { id: room.id },
        data: { lastMessageAt: this.clock.now() },
        select: { id: true },
      });
      return created;
    });
    const message = { id: stored.id, memberId: userId, chatName, body, sentAt: stored.createdAt };
    this.logAction(userId, room.id, 'message');
    const hiddenFrom = await this.prisma.roomMember.findMany({
      where: { roomId: room.id, ...activeMember, user: blockedEitherWay(userId) },
      select: { userId: true },
    });
    await this.realtime.publish({
      v: 1,
      type: 'message',
      roomId: room.id,
      message,
      hiddenFrom: hiddenFrom.map((member) => member.userId),
    });
    return message;
  }

  async messages(
    userId: string,
    typedCode: string,
    { before, after, limit }: ListChatMessagesQuery,
  ): Promise<Page<ChatMessageDto>> {
    const room = await this.memberRoom(userId, typedCode);
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        roomId: room.id,
        id: { lt: before, gt: after },
        hiddenAt: null,
        user: notBlockedEitherWay(userId),
      },
      orderBy: { id: 'desc' },
      take: limit + 1,
      select: { id: true, userId: true, body: true, createdAt: true },
    });
    const items = rows.slice(0, limit);
    const names = await this.users.chatNames([...new Set(items.map((row) => row.userId))]);
    return new Page(
      items.map((row) => ({
        id: row.id,
        memberId: row.userId,
        chatName: names.get(row.userId) ?? '',
        body: row.body,
        sentAt: row.createdAt,
      })),
      rows.length > limit ? (items.at(-1)?.id ?? null) : null,
    );
  }

  async setChatName(userId: string, chatName: string): Promise<void> {
    if (!isSafeChatName(chatName)) {
      throw new AppError('VALIDATION_FAILED', 'Pick a different chat name', [
        { field: 'chatName', message: 'chatName must not hold swear words or contact details' },
      ]);
    }
    await this.users.setChatName(userId, chatName);
    const rooms = await this.prisma.roomMember.findMany({
      where: { userId, ...activeMember },
      select: { roomId: true },
    });
    for (const { roomId } of rooms) {
      await this.realtime.publish({ v: 1, type: 'member-renamed', roomId, memberId: userId });
    }
  }

  async leave(userId: string, typedCode: string): Promise<void> {
    const room = await this.memberRoom(userId, typedCode);
    if (!(await this.departures.leave(room.id, userId))) {
      throw new AppError('NOT_ROOM_MEMBER', 'Join the room first');
    }
    this.logAction(userId, room.id, 'leave');
  }

  async remove(userId: string, typedCode: string, memberId: string): Promise<void> {
    const room = await this.find(typedCode);
    if (room.ownerUserId !== userId) {
      throw new AppError('NOT_ROOM_OWNER', 'Only the room owner can remove members');
    }
    if (memberId === userId) {
      throw new AppError('VALIDATION_FAILED', 'Leave the room instead of removing yourself');
    }
    const removed = await this.prisma.roomMember.updateMany({
      where: { roomId: room.id, userId: memberId, ...activeMember },
      data: { removedAt: this.clock.now() },
    });
    if (removed.count === 0) throw new AppError('NOT_ROOM_MEMBER', 'Not in this room');
    this.logAction(userId, room.id, 'remove');
    await this.departures.endVoice(room.id, memberId);
    await this.realtime.publish({ v: 1, type: 'member-removed', roomId: room.id, memberId });
  }

  async report(
    userId: string,
    typedCode: string,
    { memberId, messageId, reason }: CreateChatReportBody,
  ): Promise<void> {
    const room = await this.find(typedCode);
    const everJoined = await this.prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId: room.id, userId } },
      select: { roomId: true },
    });
    if (!everJoined) throw new AppError('NOT_ROOM_MEMBER', 'Join the room first');
    if (memberId === userId) {
      throw new AppError('VALIDATION_FAILED', 'You cannot report yourself', [
        { field: 'memberId', message: 'memberId must not be you' },
      ]);
    }
    await this.rateLimiter.hit(reportLimit, userId);
    const created = await this.prisma.$transaction(async (tx) => {
      const [target, message] = await Promise.all([
        tx.roomMember.findUnique({
          where: { roomId_userId: { roomId: room.id, userId: memberId } },
          select: { roomId: true },
        }),
        messageId === undefined
          ? null
          : tx.chatMessage.findFirst({
              where: { id: messageId, roomId: room.id, userId: memberId },
              select: { id: true },
            }),
      ]);
      if (!target || (messageId !== undefined && !message)) {
        throw new AppError('REPORT_TARGET_NOT_FOUND', 'Nothing to report there');
      }
      const lines = await tx.chatMessage.findMany({
        where: { roomId: room.id, id: { lte: messageId } },
        orderBy: { id: 'desc' },
        take: evidenceLength,
        select: { id: true, userId: true, body: true, createdAt: true, hiddenAt: true },
      });
      const names = await this.users.chatNames([...new Set(lines.map((line) => line.userId))]);
      const evidence: ChatReportEvidence[] = lines.reverse().map((line) => ({
        messageId: line.id,
        memberId: line.userId,
        chatName: names.get(line.userId) ?? '',
        body: line.body,
        sentAt: line.createdAt.toISOString(),
        reported: line.id === messageId,
        hidden: line.hiddenAt !== null,
      }));
      return this.reports.createChatReport(tx, {
        roomId: room.id,
        messageId: messageId ?? null,
        reportedUserId: memberId,
        reporterUserId: userId,
        reason,
        evidence,
      });
    });
    if (created) this.logger.log({ event: 'chat-report', userId, roomId: room.id, reason });
  }

  async ticket(userId: string, typedCode: string): Promise<RealtimeTicketDto> {
    await this.chatAccess.ensureChatAllowed(userId);
    const { id: roomId } = await this.find(typedCode);
    const ticket = await this.realtime.issueTicket({ roomId, userId });
    try {
      await this.openMemberRoom(userId, typedCode);
    } catch (error) {
      await this.realtime.voidTickets(userId, roomId);
      throw error;
    }
    return { ticket, url: this.env.REALTIME_PUBLIC_URL };
  }

  async invite(userId: string, typedCode: string, friendId: string): Promise<void> {
    await this.chatAccess.ensureChatAllowed(userId);
    const room = await this.openMemberRoom(userId, typedCode);
    if (await this.roomInvites.send(userId, room, friendId)) {
      this.logAction(userId, room.id, 'invite');
    }
  }

  invites(userId: string): Promise<RoomInviteDto[]> {
    return this.roomInvites.list(userId);
  }

  dismissInvite(userId: string, typedCode: string): Promise<void> {
    return this.roomInvites.dismiss(userId, typedCode);
  }

  async memberGameId(userId: string, typedCode: string): Promise<string | null> {
    const code = normaliseShortCode(typedCode);
    if (!code) return null;
    const member = await this.prisma.roomMember.findFirst({
      where: { userId, ...activeMember, room: { code, closedAt: null } },
      select: { room: { select: { gameId: true } } },
    });
    return member?.room.gameId ?? null;
  }

  async joinVoice(userId: string, typedCode: string, callId: string): Promise<VoiceSeatDto> {
    this.voiceOnly();
    await this.chatAccess.ensureChatAllowed(userId);
    const room = await this.openMemberRoom(userId, typedCode);
    if (!(await this.seats.seated(room.id)).includes(userId)) {
      await this.rateLimiter.hit(voiceJoinLimit, userId);
    }
    const taken = await this.seats.take(room.id, userId, callId);
    if (!taken) throw new AppError('VOICE_FULL', 'Voice is full');
    if (taken.replaced) await this.announceMove(userId, room.id, taken.replaced);
    const peers = await this.voicePeers.allowed(userId, taken.seated);
    this.seatsGiven.inc();
    this.logAction(userId, room.id, 'voice-join');
    await this.realtime.publish({
      v: 1,
      type: 'voice-joined',
      roomId: room.id,
      memberId: userId,
      peers,
    });
    return { ...(await this.iceServers.iceConfig()), peers, seatSeconds };
  }

  async renewVoice(userId: string, typedCode: string, callId: string): Promise<void> {
    const room = await this.voiceRoom(userId, typedCode);
    const renewal = await this.seats.renew(room.id, userId, callId);
    if (renewal === 'moved') throw new AppError('VOICE_MOVED', 'Voice moved to another tab');
    if (renewal === 'gone') {
      throw new AppError('VOICE_SEAT_GONE', 'Your Voice seat has expired; join again');
    }
  }

  async leaveVoice(userId: string, typedCode: string, callId: string): Promise<void> {
    this.voiceOnly();
    const room = await this.find(typedCode);
    if (await this.departures.endVoice(room.id, userId, callId)) {
      this.logAction(userId, room.id, 'voice-leave');
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }

  private async announceMove(
    memberId: string,
    joinedRoomId: string,
    { roomId, callId }: VoiceCallRef,
  ): Promise<void> {
    await this.realtime.publish({ v: 1, type: 'voice-moved', roomId, memberId, callId });
    if (roomId === joinedRoomId) return;
    await this.realtime.publish({ v: 1, type: 'voice-left', roomId, memberId });
  }

  private get voiceOn(): boolean {
    return this.env.ROOM_VOICE === 'on';
  }

  private voiceOnly(): void {
    if (!this.voiceOn) throw new AppError('VOICE_OFF', 'Voice is switched off');
  }

  private voiceRoom(userId: string, typedCode: string) {
    this.voiceOnly();
    return this.openMemberRoom(userId, typedCode);
  }

  private async find(typedCode: string) {
    const code = normaliseShortCode(typedCode);
    const room = code
      ? await this.prisma.room.findUnique({
          where: { code },
          select: { id: true, code: true, gameId: true, ownerUserId: true, closedAt: true },
        })
      : null;
    if (!room) throw roomNotFound();
    return room;
  }

  private async memberRoom(userId: string, typedCode: string) {
    const room = await this.find(typedCode);
    const own = await this.prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId: room.id, userId } },
      select: { leftAt: true, removedAt: true },
    });
    if (own?.removedAt) throw new AppError('REMOVED_FROM_ROOM', 'Removed from this room');
    if (!own || own.leftAt) throw new AppError('NOT_ROOM_MEMBER', 'Join the room first');
    return room;
  }

  private async openMemberRoom(userId: string, typedCode: string) {
    const room = await this.memberRoom(userId, typedCode);
    if (room.closedAt) throw roomClosed();
    return room;
  }

  private logAction(userId: string, roomId: string, action: RoomAction): void {
    this.logger.log({ event: 'room-action', userId, roomId, action });
  }
}
