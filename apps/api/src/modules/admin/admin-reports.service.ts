import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Page } from '../../common/page.js';
import { AppError } from '../../common/errors.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { ChatModeration, type HiddenMessage } from '../rooms/chat-moderation.js';
import type { RoomEvent } from '../rooms/realtime-channel.js';
import { RoomDepartures } from '../rooms/room-departures.js';
import { ChatAccessService } from '../users/chat-access.service.js';
import { UsersService } from '../users/users.service.js';
import { AdminActionsService } from './admin-actions.service.js';
import type {
  AdminAccountChatReportsDto,
  ChatAccessAction,
  AdminReportedAccountDto,
  AdminReportedGameDto,
  ListAdminReportsQuery,
  ResolvedReportsDto,
} from './admin-reports.dto.js';

@Injectable()
export class AdminReportsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly reports: ReportsService,
    private readonly actions: AdminActionsService,
    private readonly users: UsersService,
    private readonly chatAccess: ChatAccessService,
    private readonly moderation: ChatModeration,
    private readonly departures: RoomDepartures,
  ) {}

  async queue(query: ListAdminReportsQuery): Promise<Page<AdminReportedGameDto>> {
    const { items, nextCursor } = await this.reports.openQueue(query);
    const games = await this.catalog.gamesForAdmin(items.map(({ gameId }) => gameId));
    return new Page(
      items.flatMap(({ gameId, openReports, newestAt }) => {
        const game = games.get(gameId);
        if (!game) return [];
        const { slug, title, thumbnailUrl, thumbnailSrcSet, status, hiddenReason } = game;
        return [
          {
            slug,
            title,
            thumbnailUrl,
            thumbnailSrcSet,
            status,
            hiddenReason,
            openReports,
            newestAt,
          },
        ];
      }),
      nextCursor,
    );
  }

  async chatQueue(query: ListAdminReportsQuery): Promise<Page<AdminReportedAccountDto>> {
    const { items, nextCursor } = await this.reports.openChatQueue(query);
    const ids = items.map(({ userId }) => userId);
    const [names, standings] = await Promise.all([
      this.users.chatNames(ids),
      this.chatAccess.standings(ids),
    ]);
    return new Page(
      items.map(({ userId, openReports, newestAt }) => ({
        memberId: userId,
        chatName: names.get(userId) ?? null,
        openReports,
        newestAt,
        strikes: standings.get(userId)?.strikes ?? 0,
        chatAccess: standings.get(userId)?.chatAccess ?? { state: 'ok', until: null },
      })),
      nextCursor,
    );
  }

  async chatReportsAbout(memberId: string): Promise<AdminAccountChatReportsDto> {
    const [chatName, open, standing] = await Promise.all([
      this.users.chatName(memberId),
      this.reports.openChatReportsAbout(memberId),
      this.chatAccess.standing(memberId),
    ]);
    const hidden = await this.moderation.hiddenAmong(
      open.flatMap(({ evidence }) => evidence.map(({ messageId }) => messageId)),
    );
    const reports = open.map((report) => ({
      ...report,
      evidence: report.evidence.map((line) => ({
        ...line,
        hidden: line.hidden || hidden.has(line.messageId),
      })),
    }));
    return { memberId, chatName, reports, ...standing };
  }

  async dismissChatReports(adminUserId: string, memberId: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const resolved = await this.reports.resolveOpenChatReports(db, memberId, 'dismissed');
      if (resolved.length === 0) return;
      await this.actions.record(db, {
        userId: adminUserId,
        action: 'dismissChatReports',
        targetUserId: memberId,
      });
    });
  }

  async strike(adminUserId: string, memberId: string): Promise<void> {
    const { hidden, departures } = await this.prisma.$transaction(
      async (db): Promise<{ hidden: HiddenMessage[]; departures: RoomEvent[] }> => {
        const upheld = await this.reports.resolveOpenChatReports(db, memberId, 'upheld');
        if (upheld.length === 0) return { hidden: [], departures: [] };
        const reported = upheld.flatMap(({ messageId }) => (messageId ? [messageId] : []));
        const newlyHidden = await this.moderation.hide(db, reported);
        await this.chatAccess.strike(db, memberId, adminUserId);
        await this.actions.record(db, {
          userId: adminUserId,
          action: 'chatStrike',
          targetUserId: memberId,
        });
        return {
          hidden: newlyHidden,
          departures: await this.departures.leaveAllWithin(db, memberId),
        };
      },
    );
    await this.moderation.announce(hidden);
    await this.departures.announce(departures);
  }

  async hideMessage(adminUserId: string, messageId: string): Promise<void> {
    const hidden = await this.prisma.$transaction(async (db): Promise<HiddenMessage[]> => {
      const message = await this.moderation.author(db, messageId);
      if (!message) throw new AppError('NOT_FOUND', 'No message has that ID');
      const newlyHidden = await this.moderation.hide(db, [messageId]);
      if (newlyHidden.length === 0) return [];
      await this.actions.record(db, {
        userId: adminUserId,
        action: 'hideChatMessage',
        targetUserId: message.userId,
      });
      return newlyHidden;
    });
    await this.moderation.announce(hidden);
  }

  async setChatAccess(
    adminUserId: string,
    memberId: string,
    action: ChatAccessAction,
  ): Promise<void> {
    const departures = await this.prisma.$transaction(async (db): Promise<RoomEvent[]> => {
      const changed =
        action === 'remove'
          ? await this.chatAccess.remove(db, memberId)
          : await this.chatAccess.restore(db, memberId);
      if (!changed) return [];
      await this.actions.record(db, {
        userId: adminUserId,
        action: action === 'remove' ? 'removeChatAccess' : 'restoreChatAccess',
        targetUserId: memberId,
      });
      return action === 'remove' ? this.departures.leaveAllWithin(db, memberId) : [];
    });
    await this.departures.announce(departures);
  }

  async clearChatName(adminUserId: string, memberId: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      if (!(await this.chatAccess.clearChatName(db, memberId))) return;
      await this.actions.record(db, {
        userId: adminUserId,
        action: 'clearChatName',
        targetUserId: memberId,
      });
    });
  }

  resolve(userId: string, slug: string): Promise<ResolvedReportsDto> {
    return this.prisma.$transaction(async (db) => {
      const gameId = await this.catalog.gameIdOf(db, slug);
      const resolved = await this.reports.resolveOpen(db, gameId);
      if (resolved > 0) {
        await this.actions.record(db, {
          userId,
          action: 'resolveReports',
          game: { id: gameId, slug },
        });
      }
      return { resolved };
    });
  }
}
