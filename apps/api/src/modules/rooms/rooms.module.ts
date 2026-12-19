import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { UsersModule } from '../users/users.module.js';
import { BlocksController } from './blocks.controller.js';
import { IceServersProvider } from './ice-servers.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';
import { VoiceSeats } from './voice-seats.js';

@Module({
  imports: [AuthModule, CatalogModule, ReportsModule, UsersModule],
  controllers: [RoomsController, BlocksController],
  providers: [
    RoomsService,
    VoiceSeats,
    RateLimiter,
    prismaProvider,
    redisProvider,
    {
      provide: IceServersProvider,
      useFactory: (env: Env, clock: Clock) => new IceServersProvider(env, clock),
      inject: [Env, Clock],
    },
  ],
})
export class RoomsModule {}
