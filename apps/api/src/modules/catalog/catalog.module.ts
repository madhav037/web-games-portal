import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { redisProvider } from '../../common/redis.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { GameImages } from './game-images.js';
import { RankingsService } from './rankings.service.js';
import { SwipeFeedService } from './swipe-feed.service.js';

@Module({
  controllers: [CatalogController],
  providers: [
    CatalogService,
    GameImages,
    RatingTotals,
    RankingsService,
    SwipeFeedService,
    prismaProvider,
    redisProvider,
  ],
  exports: [CatalogService, SwipeFeedService],
})
export class CatalogModule {}
