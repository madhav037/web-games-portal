import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Page } from '../../common/page.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { UsersService } from '../users/users.service.js';
import { AdminActionsService } from './admin-actions.service.js';
import type {
  AdminAccountChatReportsDto,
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
    const names = await this.users.chatNames(items.map(({ userId }) => userId));
    return new Page(
      items.map(({ userId, openReports, newestAt }) => ({
        memberId: userId,
        chatName: names.get(userId) ?? null,
        openReports,
        newestAt,
      })),
      nextCursor,
    );
  }

  async chatReportsAbout(memberId: string): Promise<AdminAccountChatReportsDto> {
    const [chatName, reports] = await Promise.all([
      this.users.chatName(memberId),
      this.reports.openChatReportsAbout(memberId),
    ]);
    return { memberId, chatName, reports };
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
