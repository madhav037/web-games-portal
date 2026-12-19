import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PresenceModule } from '../friends/presence.module.js';
import { RatingsModule } from '../ratings/ratings.module.js';
import { LibraryController } from './library.controller.js';
import { LibraryService } from './library.service.js';

@Module({
  imports: [AuthModule, CatalogModule, RatingsModule, PresenceModule],
  controllers: [LibraryController],
  providers: [LibraryService, RateLimiter, prismaProvider, redisProvider],
})
export class LibraryModule {}
