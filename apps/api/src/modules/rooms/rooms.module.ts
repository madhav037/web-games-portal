import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { UsersModule } from '../users/users.module.js';
import { RealtimeChannel } from './realtime-channel.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [AuthModule, CatalogModule, UsersModule],
  controllers: [RoomsController],
  providers: [RoomsService, RealtimeChannel, RateLimiter, prismaProvider, redisProvider],
})
export class RoomsModule {}
