import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ChallengesController } from './challenges.controller.js';
import { ChallengesService } from './challenges.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [ChallengesController],
  providers: [ChallengesService, RateLimiter, prismaProvider, redisProvider],
})
export class ChallengesModule {}
