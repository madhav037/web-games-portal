import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { redisProvider } from '../../common/redis.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { RoomDepartures } from '../rooms/room-departures.js';
import { UsersService } from './users.service.js';

@Module({
  providers: [
    UsersService,
    RatingTotals,
    RealtimeChannel,
    RoomDepartures,
    prismaProvider,
    redisProvider,
  ],
  exports: [UsersService, RealtimeChannel, RoomDepartures],
})
export class UsersModule {}
