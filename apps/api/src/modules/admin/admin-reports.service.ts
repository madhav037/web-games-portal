import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Page } from '../../common/page.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { AdminActionsService } from './admin-actions.service.js';
import type {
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
