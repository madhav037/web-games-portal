import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ChatReportsMetric } from './chat-reports-metric.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [ReportsController],
  providers: [ReportsService, ChatReportsMetric, RateLimiter, prismaProvider, redisProvider],
  exports: [ReportsService],
})
export class ReportsModule {}
