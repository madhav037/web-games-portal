import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PresenceModule } from '../friends/presence.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { UsersModule } from '../users/users.module.js';
import { BlocksController } from './blocks.controller.js';
import { RoomInvites } from './room-invites.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [AuthModule, CatalogModule, PresenceModule, ReportsModule, UsersModule],
  controllers: [RoomsController, BlocksController],
  providers: [RoomsService, RoomInvites, RateLimiter, prismaProvider, redisProvider],
  exports: [RoomsService],
})
export class RoomsModule {}
