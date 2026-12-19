import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';

@Module({
  imports: [AuthModule, UsersModule],
  controllers: [FriendsController],
  providers: [FriendsService, prismaProvider],
})
export class FriendsModule {}
