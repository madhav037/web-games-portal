import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { UsersModule } from '../users/users.module.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';
import { PresenceModule } from './presence.module.js';

@Module({
  imports: [AuthModule, UsersModule, RoomsModule, PresenceModule],
  controllers: [FriendsController],
  providers: [FriendsService, RateLimiter, prismaProvider, redisProvider],
})
export class FriendsModule {}
