import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { type ChatReportReason, Prisma, PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { Page } from '../../common/page.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { type ChatReportReasonKey, chatReportReasonKeys } from './chat-report-reasons.js';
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

export interface OpenChatReportsOfAccount {
  userId: string;
  openReports: { reason: ChatReportReasonKey; count: number }[];
  newestAt: Date;
}

export interface ChatReportEvidence {
  messageId: string;
  memberId: string;
  chatName: string;
  body: string;
  sentAt: string;
  reported: boolean;
  hidden: boolean;
}

export interface OpenChatReport {
  id: string;
  reason: ChatReportReasonKey;
  createdAt: Date;
  roomCode: string | null;
  messageId: string | null;
  evidence: ChatReportEvidence[];
}

export interface NewChatReport {
  roomId: string;
  messageId: string | null;
  reportedUserId: string;
  reporterUserId: string;
  reason: ChatReportReasonKey;
  evidence: ChatReportEvidence[];
}

interface QueueQuery {
  cursor?: string;
  limit: number;
}

interface QueueRow {
  key: string;
  newestAt: Date;
  counts: Partial<Record<string, number>>;
}

const chatReportReasonKeyOf = {
  bullying: 'bullying',
  sexual: 'sexual',
  personalInfo: 'personal-info',
  spam: 'spam',
  under13: 'under-13',
  other: 'other',
} as const satisfies Record<ChatReportReason, ChatReportReasonKey>;

function countsInOrder<Reason extends string>(
  reasons: readonly Reason[],
  counts: Partial<Record<string, number>>,
): { reason: Reason; count: number }[] {
  return reasons.flatMap((reason) => {
    const count = counts[reason];
    return count ? [{ reason, count }] : [];
  });
}

@Injectable()
export class ReportsService implements OnModuleDestroy {
  private readonly logger = new Logger('Reports');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly rateLimiter: RateLimiter,
    private readonly clock: Clock,
  ) {}

  async create({ gameSlug, reason }: CreateReportBody, clientIp: string): Promise<void> {
    await this.rateLimiter.hit(reportLimit, clientIp);
    const gameId = await this.catalog.activeGameId(gameSlug);
    await this.prisma.report.create({
      data: { targetType: 'game', gameId, reason: storedReportReason[reason] },
    });
    this.logger.log({ event: 'report', gameSlug, reason });
  }

  async openQueue(query: QueueQuery): Promise<Page<OpenReportsOfGame>> {
    // shortcut: groups every open report on each read; add a partial index on (game_id, created_at) WHERE status = 'open' once open reports reach tens of thousands
    const { items, nextCursor } = await this.groupedOpen(
      Prisma.sql`SELECT game_id AS key, reason::text AS reason, created_at FROM reports
        WHERE status = 'open' AND target_type = 'game' AND game_id IS NOT NULL`,
      query,
    );
    return new Page(
      items.map(({ key, newestAt, counts }) => ({
        gameId: key,
        newestAt,
        openReports: countsInOrder(reportReasonKeys, counts),
      })),
      nextCursor,
    );
  }

  async openChatQueue(query: QueueQuery): Promise<Page<OpenChatReportsOfAccount>> {
    const { items, nextCursor } = await this.groupedOpen(
      Prisma.sql`SELECT reported_user_id AS key, reason::text AS reason, created_at
        FROM chat_reports WHERE status = 'open'`,
      query,
    );
    return new Page(
      items.map(({ key, newestAt, counts }) => ({
        userId: key,
        newestAt,
        openReports: countsInOrder(chatReportReasonKeys, counts),
      })),
      nextCursor,
    );
  }

  async openChatReportsAbout(userId: string): Promise<OpenChatReport[]> {
    const rows = await this.prisma.chatReport.findMany({
      where: { reportedUserId: userId, status: 'open' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        reason: true,
        createdAt: true,
        messageId: true,
        evidence: true,
        room: { select: { code: true } },
      },
    });
    return rows.map(({ room, reason, evidence, ...report }) => ({
      ...report,
      reason: chatReportReasonKeyOf[reason],
      roomCode: room?.code ?? null,
      evidence: Array.isArray(evidence)
        ? (evidence as unknown as ChatReportEvidence[]).map((line) => ({
            ...line,
            hidden: line.hidden === true,
          }))
        : [],
    }));
  }

  async resolveOpenChatReports(
    db: Prisma.TransactionClient,
    reportedUserId: string,
    status: 'dismissed' | 'upheld',
  ): Promise<{ messageId: string | null }[]> {
    return db.chatReport.updateManyAndReturn({
      where: { reportedUserId, status: 'open' },
      data: { status, resolvedAt: this.clock.now() },
      select: { messageId: true },
    });
  }

  async oldestOpenChatReportSeconds(): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ seconds: number }[]>`
      SELECT COALESCE(GREATEST(extract(epoch FROM now() - min(created_at)), 0), 0)::float8
        AS seconds
      FROM chat_reports WHERE status = 'open'`;
    return row?.seconds ?? 0;
  }

  async createChatReport(db: Prisma.TransactionClient, report: NewChatReport): Promise<boolean> {
    const created = await db.$queryRaw<{ id: string }[]>`
      INSERT INTO chat_reports
        (room_id, message_id, reported_user_id, reporter_user_id, reason, evidence)
      VALUES (${report.roomId}::uuid, ${report.messageId}::uuid, ${report.reportedUserId}::uuid,
        ${report.reporterUserId}::uuid, ${report.reason}::chat_report_reason,
        ${JSON.stringify(report.evidence)}::jsonb)
      ON CONFLICT DO NOTHING
      RETURNING id`;
    return created.length > 0;
  }

  private async groupedOpen(
    openReports: Prisma.Sql,
    { cursor, limit }: QueueQuery,
  ): Promise<Page<QueueRow>> {
    const after = cursor === undefined ? undefined : decodeReportQueueCursor(cursor);
    const rows = await this.prisma.$queryRaw<(QueueRow & { newestAtMicros: string })[]>`
      WITH open_reports AS (${openReports}), per_reason AS (
        SELECT key, reason, count(*)::int AS count, max(created_at) AS newest_at
        FROM open_reports
        GROUP BY key, reason
      ), per_key AS (
        SELECT key,
          max(newest_at) AS newest_at,
          (extract(epoch FROM max(newest_at)) * 1000000)::bigint AS newest_at_micros,
          jsonb_object_agg(reason, count) AS counts
        FROM per_reason
        GROUP BY key
      )
      SELECT key::text AS key, newest_at AS "newestAt",
        newest_at_micros::text AS "newestAtMicros", counts
      FROM per_key
      WHERE ${
        after
          ? Prisma.sql`(newest_at_micros, key) < (${after.newestAtMicros}::bigint, ${after.id}::uuid)`
          : Prisma.sql`true`
      }
      ORDER BY newest_at_micros DESC, key DESC
      LIMIT ${limit + 1}`;
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return new Page(
      page.map(({ key, newestAt, counts }) => ({ key, newestAt, counts })),
      rows.length > limit && last
        ? encodeReportQueueCursor({ newestAtMicros: last.newestAtMicros, id: last.key })
        : null,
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
