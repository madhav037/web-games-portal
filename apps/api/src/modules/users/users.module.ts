import { Module } from '@nestjs/common';
import { prismaProvider } from '../../common/prisma.js';
import { UsersService } from './users.service.js';

@Module({
  providers: [UsersService, prismaProvider],
  exports: [UsersService],
})
export class UsersModule {}
