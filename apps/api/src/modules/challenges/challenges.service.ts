import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { insertWithFreshCode, normaliseShortCode } from '../../common/short-code.js';
import type { ChallengeDto, CreateChallengeBody, CreatedChallengeDto } from './challenge.dto.js';
import { type ChallengeLineKey, challengeLines } from './challenge-lines.js';

const creationLimit = { name: 'challenge-create', max: 20, windowSeconds: 60 * 60 };
const challengeNotFound = () => new AppError('CHALLENGE_NOT_FOUND', 'Challenge link not found');

@Injectable()
export class ChallengesService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly rateLimiter: RateLimiter,
    private readonly env: Env,
  ) {}

  async create(
    { gameSlug, messageKey }: CreateChallengeBody,
    clientIp: string,
    creatorUserId: string | null,
  ): Promise<CreatedChallengeDto> {
    await this.rateLimiter.hit(creationLimit, clientIp);
    const gameId = await this.catalog.activeGameId(gameSlug);
    const code = await insertWithFreshCode(async (code) => {
      await this.prisma.challenge.create({ data: { code, gameId, messageKey, creatorUserId } });
      return code;
    });
    return {
      code,
      url: new URL(`/c/${code}`, this.env.WEB_ORIGIN).href,
      message: challengeLines[messageKey],
    };
  }

  async read(typedCode: string): Promise<ChallengeDto> {
    const code = normaliseShortCode(typedCode);
    const challenge = code
      ? await this.prisma.challenge.findUnique({
          where: { code },
          select: { gameId: true, messageKey: true },
        })
      : null;
    if (!code || !challenge) throw challengeNotFound();
    const messageKey = challenge.messageKey as ChallengeLineKey;
    return {
      code,
      gameSlug: await this.catalog.gameSlug(challenge.gameId),
      messageKey,
      message: challengeLines[messageKey],
    };
  }

  async countOpen(typedCode: string): Promise<void> {
    const code = normaliseShortCode(typedCode);
    const { count } = code
      ? await this.prisma.challenge.updateMany({
          where: { code },
          data: { opens: { increment: 1 } },
        })
      : { count: 0 };
    if (count === 0) throw challengeNotFound();
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
