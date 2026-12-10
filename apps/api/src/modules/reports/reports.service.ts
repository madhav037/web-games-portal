import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@wgp/db';
import { Page } from '../../common/page.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { CreateReportBody } from './report.dto.js';
import { type ReportReasonKey, reportReasonKeys, storedReportReason } from './report-reasons.js';
import { decodeReportQueueCursor, encodeReportQueueCursor } from './report-queue-cursor.js';

const reportLimit = { name: 'report-create', max: 10, windowSeconds: 60 * 60 };

export interface OpenReportCount {
  reason: ReportReasonKey;
  count: number;
}

export interface OpenReportsOfGame {
  gameId: string;
  openReports: OpenReportCount[];
  newestAt: Date;
}

interface QueueRow {
  gameId: string;
  newestAt: Date;
  newestAtMicros: string;
  counts: Partial<Record<ReportReasonKey, number>>;
}

@Injectable()
export class ReportsService implements OnModuleDestroy {
  private readonly logger = new Logger('Reports');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly rateLimiter: RateLimiter,
  ) {}

  async create({ gameSlug, reason }: CreateReportBody, clientIp: string): Promise<void> {
    await this.rateLimiter.hit(reportLimit, clientIp);
    const gameId = await this.catalog.activeGameId(gameSlug);
    await this.prisma.report.create({
      data: { targetType: 'game', gameId, reason: storedReportReason[reason] },
    });
    this.logger.log({ event: 'report', gameSlug, reason });
  }

  async openQueue({
    cursor,
    limit,
  }: {
    cursor?: string;
    limit: number;
  }): Promise<Page<OpenReportsOfGame>> {
    const after = cursor === undefined ? undefined : decodeReportQueueCursor(cursor);
    // shortcut: groups every open report on each read; add a partial index on (game_id, created_at) WHERE status = 'open' once open reports reach tens of thousands
    const rows = await this.prisma.$queryRaw<QueueRow[]>`
      WITH per_reason AS (
        SELECT game_id, reason::text AS reason, count(*)::int AS count, max(created_at) AS newest_at
        FROM reports
        WHERE status = 'open' AND target_type = 'game' AND game_id IS NOT NULL
        GROUP BY game_id, reason
      ), per_game AS (
        SELECT game_id,
          max(newest_at) AS newest_at,
          (extract(epoch FROM max(newest_at)) * 1000000)::bigint AS newest_at_micros,
          jsonb_object_agg(reason, count) AS counts
        FROM per_reason
        GROUP BY game_id
      )
      SELECT game_id AS "gameId", newest_at AS "newestAt",
        newest_at_micros::text AS "newestAtMicros", counts
      FROM per_game
      WHERE ${
        after
          ? Prisma.sql`(newest_at_micros, game_id) < (${after.newestAtMicros}::bigint, ${after.gameId}::uuid)`
          : Prisma.sql`true`
      }
      ORDER BY newest_at_micros DESC, game_id DESC
      LIMIT ${limit + 1}`;
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return new Page(
      page.map(({ gameId, newestAt, counts }) => ({
        gameId,
        newestAt,
        openReports: reportReasonKeys.flatMap((reason) => {
          const count = counts[reason];
          return count ? [{ reason, count }] : [];
        }),
      })),
      rows.length > limit && last ? encodeReportQueueCursor(last) : null,
    );
  }

  async resolveOpen(db: Prisma.TransactionClient, gameId: string): Promise<number> {
    const { count } = await db.report.updateMany({
      where: { gameId, status: 'open' },
      data: { status: 'resolved' },
    });
    return count;
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
