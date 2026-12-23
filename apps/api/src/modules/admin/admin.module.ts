import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { ChatModeration } from '../rooms/chat-moderation.js';
import { UsersModule } from '../users/users.module.js';
import { AdminAccess, AdminGuard } from './admin-access.service.js';
import { AdminActionsService } from './admin-actions.service.js';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import { AdminController } from './admin.controller.js';
import { AdminGamesService } from './admin-games.service.js';
import { AdminReportsService } from './admin-reports.service.js';
import { CachePurgeQueue } from './cache-purge-queue.js';
import { SecondFactorService } from './second-factor.service.js';

@Module({
  imports: [AuthModule, CatalogModule, ReportsModule, UsersModule],
  controllers: [AdminController],
  providers: [
    AdminAccess,
    AdminGuard,
    AdminActionsService,
    AdminAnalyticsService,
    AdminGamesService,
    AdminReportsService,
    CachePurgeQueue,
    ChatModeration,
    SecondFactorService,
    RateLimiter,
    prismaProvider,
    redisProvider,
  ],
})
export class AdminModule {}
