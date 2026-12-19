import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { redisProvider } from '../../common/redis.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { RoomDepartures } from '../rooms/room-departures.js';
import { ChatAccessService } from './chat-access.service.js';
import { UsersService } from './users.service.js';

@Module({
  providers: [
    UsersService,
    ChatAccessService,
    RatingTotals,
    RealtimeChannel,
    RoomDepartures,
    prismaProvider,
    redisProvider,
  ],
  exports: [UsersService, ChatAccessService, RealtimeChannel, RoomDepartures],
})
export class UsersModule {}
