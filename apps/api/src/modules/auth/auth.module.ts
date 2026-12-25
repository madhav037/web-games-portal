import { Module } from '@nestjs/common';
import { Mailer } from '../../common/mailer.js';
import { prismaProvider } from '../../common/prisma.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { PresenceModule } from '../friends/presence.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { EmailLinkService } from './email-link.service.js';
import { GoogleSignInService } from './google-sign-in.service.js';
import { SessionsService } from './sessions.service.js';

@Module({
  imports: [PresenceModule, UsersModule],
  controllers: [AuthController],
  providers: [
    EmailLinkService,
    GoogleSignInService,
    SessionsService,
    Mailer,
    RateLimiter,
    prismaProvider,
    redisProvider,
  ],
  exports: [SessionsService],
})
export class AuthModule {}
