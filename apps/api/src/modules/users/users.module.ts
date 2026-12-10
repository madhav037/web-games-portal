import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { redisProvider } from '../../common/redis.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { UsersService } from './users.service.js';

@Module({
  providers: [UsersService, RatingTotals, prismaProvider, redisProvider],
  exports: [UsersService],
})
export class UsersModule {}
