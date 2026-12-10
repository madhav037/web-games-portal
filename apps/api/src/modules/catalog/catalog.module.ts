import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { redisProvider } from '../../common/redis.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { CatalogController } from './catalog.controller.js';
import { redisProvider } from '../../common/redis.js';
import { CatalogService } from './catalog.service.js';
import { RankingsService } from './rankings.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, RatingTotals, RankingsService, prismaProvider, redisProvider],
  exports: [CatalogService],
})
export class CatalogModule {}
