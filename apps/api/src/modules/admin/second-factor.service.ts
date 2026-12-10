import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { siteName } from '../../common/site.js';
import { SessionsService } from '../auth/sessions.service.js';
import { AdminActionsService } from './admin-actions.service.js';
import type { SecondFactorSetupDto, SecondFactorState } from './admin.dto.js';
import { open, seal } from './secret-box.js';
import { base32Encode, totpCode, totpStep } from './totp.js';

const secretBytes = 20;
const freshForMs = 12 * 60 * 60 * 1000;
const attempts = { name: 'admin-second-factor', max: 5, windowSeconds: 15 * 60 };

const invalidCode = () => new AppError('SECOND_FACTOR_INVALID', "That code didn't work");

@Injectable()
export class SecondFactorService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sessions: SessionsService,
    private readonly actions: AdminActionsService,
    private readonly limiter: RateLimiter,
    private readonly clock: Clock,
    private readonly env: Env,
  ) {}

  async state(userId: string, sessionToken: string): Promise<SecondFactorState> {
    const factor = await this.prisma.adminSecondFactor.findUnique({
      where: { userId },
      select: { enabledAt: true },
    });
    if (!factor?.enabledAt) return 'setup-required';
    const verifiedAt = await this.sessions.secondFactorAt(sessionToken);
    const fresh =
      verifiedAt !== null && this.clock.now().getTime() - verifiedAt.getTime() < freshForMs;
    return fresh ? 'verified' : 'required';
  }

  async setUp(userId: string): Promise<SecondFactorSetupDto> {
    const secret = randomBytes(secretBytes);
    const secretCiphertext = new Uint8Array(seal(this.key(), secret));
    await this.prisma.adminSecondFactor.upsert({
      where: { userId },
      create: { userId, secretCiphertext },
      update: { secretCiphertext, lastUsedStep: null },
    });
    const key = base32Encode(secret);
    const issuer = encodeURIComponent(siteName);
    return { key, uri: `otpauth://totp/${issuer}:admin?secret=${key}&issuer=${issuer}` };
  }

  async enable(userId: string, sessionToken: string, code: string): Promise<void> {
    await this.accept(userId, sessionToken, code, true);
  }

  async verify(userId: string, sessionToken: string, code: string): Promise<void> {
    await this.accept(userId, sessionToken, code, false);
  }

  private async accept(
    userId: string,
    sessionToken: string,
    code: string,
    enabling: boolean,
  ): Promise<void> {
    await this.limiter.hit(attempts, userId);
    const factor = await this.prisma.adminSecondFactor.findUnique({ where: { userId } });
    if (!factor) throw invalidCode();
    const secret = open(this.key(), Buffer.from(factor.secretCiphertext));
    const current = totpStep(this.clock.now());
    const step = [current - 1, current, current + 1].find(
      (candidate) =>
        (factor.lastUsedStep === null || BigInt(candidate) > factor.lastUsedStep) &&
        timingSafeEqual(Buffer.from(totpCode(secret, candidate)), Buffer.from(code)),
    );
    if (step === undefined) throw invalidCode();
    await this.prisma.$transaction(async (db) => {
      const { count } = await db.adminSecondFactor.updateMany({
        where: {
          userId,
          enabledAt: enabling ? null : { not: null },
          OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: BigInt(step) } }],
        },
        data: { lastUsedStep: BigInt(step), ...(enabling && { enabledAt: this.clock.now() }) },
      });
      if (count === 0) throw invalidCode();
      if (enabling) await this.actions.record(db, { userId, action: 'secondFactorEnabled' });
    });
    await this.sessions.markSecondFactor(sessionToken);
  }

  private key(): Buffer {
    if (!this.env.ADMIN_TOTP_KEY) {
      throw new AppError('ADMIN_NOT_CONFIGURED', 'The admin panel is not set up on this server');
    }
    return Buffer.from(this.env.ADMIN_TOTP_KEY, 'base64');
  }
}
