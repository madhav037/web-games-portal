import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@wgp/db';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { newChallengeCode, normaliseChallengeCode } from './challenge-code.js';
import type { ChallengeDto, CreateChallengeBody, CreatedChallengeDto } from './challenge.dto.js';
import { type ChallengeLineKey, challengeLines } from './challenge-lines.js';

const creationLimit = { name: 'challenge-create', max: 20, windowSeconds: 60 * 60 };
const codeAttempts = 5;

const isCodeClash = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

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
    const code = await this.insertWithFreshCode({ gameId, messageKey, creatorUserId });
    return {
      code,
      url: new URL(`/c/${code}`, this.env.WEB_ORIGIN).href,
      message: challengeLines[messageKey],
    };
  }

  async read(typedCode: string): Promise<ChallengeDto> {
    const code = normaliseChallengeCode(typedCode);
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
    const code = normaliseChallengeCode(typedCode);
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

  private async insertWithFreshCode(challenge: {
    gameId: string;
    messageKey: ChallengeLineKey;
    creatorUserId: string | null;
  }): Promise<string> {
    for (let attempt = 1; ; attempt += 1) {
      const code = newChallengeCode();
      try {
        await this.prisma.challenge.create({ data: { code, ...challenge } });
        return code;
      } catch (error) {
        if (!isCodeClash(error) || attempt === codeAttempts) throw error;
      }
    }
  }
}
