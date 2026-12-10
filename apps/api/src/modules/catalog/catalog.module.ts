import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { CatalogController } from './catalog.controller.js';
import { redisProvider } from '../../common/redis.js';
import { CatalogService } from './catalog.service.js';
import { RankingsService } from './rankings.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, RankingsService, prismaProvider, redisProvider],
  exports: [CatalogService],
})
export class CatalogModule {}
