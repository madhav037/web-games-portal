import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { redisProvider } from '../../common/redis.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { UsersModule } from '../users/users.module.js';
import { FriendPresence } from './friend-presence.js';

@Module({
  imports: [CatalogModule, UsersModule],
  providers: [FriendPresence, prismaProvider, redisProvider],
  exports: [FriendPresence],
})
export class PresenceModule {}
