import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { CreateReportBody } from './report.dto.js';
import { storedReportReason } from './report-reasons.js';

const reportLimit = { name: 'report-create', max: 10, windowSeconds: 60 * 60 };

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

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
