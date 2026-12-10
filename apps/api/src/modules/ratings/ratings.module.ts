import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { RatingTotals } from './rating-totals.js';
import { RatingsController } from './ratings.controller.js';
import { RatingsService } from './ratings.service.js';

@Module({
  imports: [AuthModule, CatalogModule],
  controllers: [RatingsController],
  providers: [RatingsService, RatingTotals, RateLimiter, prismaProvider, redisProvider],
  exports: [RatingsService],
})
export class RatingsModule {}
