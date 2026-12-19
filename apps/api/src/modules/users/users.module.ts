import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { FriendErasure } from '../friends/friend-erasure.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { RealtimeChannel } from '../rooms/realtime-channel.js';
import { RoomDepartures } from '../rooms/room-departures.js';
import { VoiceSeats } from '../rooms/voice-seats.js';
import { ChatAccessService } from './chat-access.service.js';
import { UserBlocks } from './user-blocks.service.js';
import { UsersService } from './users.service.js';

@Module({
  providers: [
    UsersService,
    UserBlocks,
    RateLimiter,
    ChatAccessService,
    RatingTotals,
    RealtimeChannel,
    RoomDepartures,
    FriendErasure,
    VoiceSeats,
    prismaProvider,
    redisProvider,
  ],
  exports: [
    UsersService,
    UserBlocks,
    ChatAccessService,
    RealtimeChannel,
    RoomDepartures,
    VoiceSeats,
  ],
})
export class UsersModule {}
