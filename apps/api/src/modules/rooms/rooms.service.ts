import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { insertWithFreshCode, normaliseShortCode } from '../../common/short-code.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { UsersService } from '../users/users.service.js';
import type { CreatedRoomDto, RoomDto, RoomStatusDto } from './room.dto.js';

export const roomCapacity = 8;

type RoomAction = 'create' | 'join';

const roomNotFound = () => new AppError('ROOM_NOT_FOUND', 'Room not found');

@Injectable()
export class RoomsService implements OnModuleDestroy {
  private readonly logger = new Logger('Rooms');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly users: UsersService,
    private readonly env: Env,
    private readonly clock: Clock,
  ) {}

  async create(userId: string, gameSlug: string): Promise<CreatedRoomDto> {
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
    return { code: room.code, gameSlug: await this.catalog.gameSlug(room.gameId) };
  }

  async status(userId: string, typedCode: string): Promise<RoomStatusDto> {
    const room = await this.find(typedCode);
    const [own, active, chatName, gameSlug] = await Promise.all([
      this.prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId: room.id, userId } },
        select: { leftAt: true, removedAt: true },
      }),
      this.prisma.roomMember.findMany({
        where: { roomId: room.id, leftAt: null, removedAt: null },
        orderBy: { joinedAt: 'asc' },
        select: { userId: true },
      }),
      this.users.chatName(userId),
      this.catalog.gameSlug(room.gameId),
    ]);
    const member = own !== null && own.leftAt === null && own.removedAt === null;
    const names = member ? await this.users.chatNames(active.map((row) => row.userId)) : new Map();
    return {
      code: room.code,
      gameSlug,
      status: room.closedAt ? 'closed' : 'open',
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
              },
            ]
          : [];
      }),
    };
  }

  async join(userId: string, typedCode: string): Promise<RoomStatusDto> {
    const room = await this.find(typedCode);
    const joined = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${room.id}::uuid FOR UPDATE`;
      const own = await tx.roomMember.findUnique({
        where: { roomId_userId: { roomId: room.id, userId } },
        select: { leftAt: true, removedAt: true },
      });
      if (own?.removedAt) throw new AppError('REMOVED_FROM_ROOM', 'Removed from this room');
      if (own && own.leftAt === null) return false;
      if (room.closedAt) throw new AppError('ROOM_CLOSED', 'This room has closed');
      if (!(await this.users.chatName(userId))) {
        throw new AppError('CHAT_NAME_REQUIRED', 'Pick a chat name first');
      }
      const members = await tx.roomMember.count({
        where: { roomId: room.id, leftAt: null, removedAt: null },
      });
      if (members >= roomCapacity) throw new AppError('ROOM_FULL', 'This room is full');
      await tx.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId } },
        create: { roomId: room.id, userId },
        update: { leftAt: null, joinedAt: this.clock.now() },
      });
      return true;
    });
    if (joined) this.logAction(userId, room.id, 'join');
    return this.status(userId, room.code);
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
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

  private logAction(userId: string, roomId: string, action: RoomAction): void {
    this.logger.log({ event: 'room-action', userId, roomId, action });
  }
}
