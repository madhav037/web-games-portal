import { Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { Mailer } from '../../common/mailer.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { UsersService } from '../users/users.service.js';
import type { ConfirmEmailLinkBody, RequestEmailLinkBody } from './auth.dto.js';
import { newSecretToken, sha256 } from './secret-token.js';
import { signInEmail } from './sign-in-email.js';
import { SessionsService } from './sessions.service.js';

const linkSeconds = 15 * 60;
const perIpLimit = { name: 'email-link-ip', max: 10, windowSeconds: 60 * 60 };
const perAddressLimit = { name: 'email-link-address', max: 3, windowSeconds: 15 * 60 };
const confirmLimit = { name: 'email-link-confirm', max: 10, windowSeconds: 15 * 60 };

interface PendingLink {
  email: string;
  ageConfirmed: boolean;
}

const linkKey = (token: string) => `email-link:${sha256(token)}`;
const linkExpired = () => new AppError('LINK_EXPIRED', 'This sign-in link has expired or was used');

@Injectable()
export class EmailLinkService {
  constructor(
    private readonly redis: Redis,
    private readonly rateLimiter: RateLimiter,
    private readonly mailer: Mailer,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly clock: Clock,
    private readonly env: Env,
  ) {}

  async request({ email, ageConfirmed }: RequestEmailLinkBody, clientIp: string): Promise<void> {
    await this.rateLimiter.hit(perIpLimit, clientIp);
    await this.rateLimiter.hit(perAddressLimit, sha256(email));
    const token = newSecretToken();
    const pending: PendingLink = { email, ageConfirmed: ageConfirmed === true };
    await this.redis.set(linkKey(token), JSON.stringify(pending), 'EX', linkSeconds);
    const link = new URL('/sign-in/confirm', this.env.WEB_ORIGIN);
    link.searchParams.set('token', token);
    if (await this.mailer.send(signInEmail(email, link.href))) return;
    await this.redis.del(linkKey(token));
    throw new AppError('EMAIL_NOT_SENT', "Couldn't send the email, try again");
  }

  async confirm({ token, ageConfirmed }: ConfirmEmailLinkBody, clientIp: string): Promise<string> {
    await this.rateLimiter.hit(confirmLimit, clientIp);
    const waiting = await this.redis.get(linkKey(token));
    if (!waiting) throw linkExpired();
    const { email, ageConfirmed: askedAsAdult } = JSON.parse(waiting) as PendingLink;
    if (!askedAsAdult && ageConfirmed !== true && !(await this.users.exists(email))) {
      throw new AppError('AGE_REQUIRED', 'Answer the age question to create an account');
    }
    if (!(await this.redis.getdel(linkKey(token)))) throw linkExpired();
    const userId = await this.users.signInWithEmail(email, this.clock.now());
    return this.sessions.start(userId);
  }
}
