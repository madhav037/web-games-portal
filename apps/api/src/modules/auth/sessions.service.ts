import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';
import { UsersService } from '../users/users.service.js';
import { newSecretToken, sha256 } from './secret-token.js';

const day = 24 * 60 * 60 * 1000;
export const sessionLifetimeSeconds = 90 * 24 * 60 * 60;
const cacheSeconds = 5 * 60;

interface CachedSession {
  id: string;
  userId: string;
  email: string | null;
  expiresAt: number;
  lastSeenAt: number;
  startedAt: number;
}

export interface ActiveSession {
  userId: string;
  email: string | null;
  extended: boolean;
  startedAt: Date;
}

const cacheKey = (tokenHash: string) => `session:${tokenHash}`;

@Injectable()
export class SessionsService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly users: UsersService,
    private readonly clock: Clock,
  ) {}

  async start(userId: string): Promise<string> {
    const token = newSecretToken();
    const now = this.clock.now();
    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256(token),
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + sessionLifetimeSeconds * 1000),
      },
    });
    return token;
  }

  async resolve(token: string): Promise<ActiveSession | null> {
    const tokenHash = sha256(token);
    const session = await this.cached(tokenHash);
    if (!session) return null;
    const now = this.clock.now().getTime();
    if (session.expiresAt <= now) {
      await this.end(token);
      return null;
    }
    const extended = now - session.lastSeenAt >= day;
    if (extended && !(await this.extend(tokenHash, session, now))) return null;
    return {
      userId: session.userId,
      email: session.email,
      extended,
      startedAt: new Date(session.startedAt),
    };
  }

  async end(token: string): Promise<void> {
    const tokenHash = sha256(token);
    await this.evict([tokenHash]);
    await this.prisma.session.deleteMany({ where: { tokenHash } });
    await this.evict([tokenHash]);
  }

  async endAll(userId: string): Promise<void> {
    const sessions = await this.prisma.session.findMany({
      where: { userId },
      select: { tokenHash: true },
    });
    const tokenHashes = sessions.map(({ tokenHash }) => tokenHash);
    await this.evict(tokenHashes);
    await this.prisma.session.deleteMany({ where: { userId } });
    await this.evict(tokenHashes);
  }

  async secondFactorAt(token: string): Promise<Date | null> {
    const row = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(token) },
      select: { secondFactorAt: true },
    });
    return row?.secondFactorAt ?? null;
  }

  async markSecondFactor(token: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { tokenHash: sha256(token) },
      data: { secondFactorAt: this.clock.now() },
    });
  }

  async forgetSecondFactors(userId: string): Promise<void> {
    await this.prisma.session.updateMany({ where: { userId }, data: { secondFactorAt: null } });
  }

  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
    await this.prisma.$disconnect();
  }

  private async evict(tokenHashes: string[]): Promise<void> {
    if (tokenHashes.length > 0) await this.redis.del(...tokenHashes.map(cacheKey));
  }

  private async cached(tokenHash: string): Promise<CachedSession | null> {
    const hit = await this.redis.get(cacheKey(tokenHash)).catch(() => null);
    if (hit) return JSON.parse(hit) as CachedSession;
    const row = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (!row) return null;
    const session = {
      id: row.id,
      userId: row.userId,
      email: await this.users.email(row.userId),
      expiresAt: row.expiresAt.getTime(),
      lastSeenAt: row.lastSeenAt.getTime(),
      startedAt: row.createdAt.getTime(),
    };
    return (await this.cache(tokenHash, session)) ? session : null;
  }

  private async extend(tokenHash: string, session: CachedSession, now: number): Promise<boolean> {
    const expiresAt = now + sessionLifetimeSeconds * 1000;
    await this.prisma.session.updateMany({
      where: { id: session.id },
      data: { lastSeenAt: new Date(now), expiresAt: new Date(expiresAt) },
    });
    return this.cache(tokenHash, { ...session, lastSeenAt: now, expiresAt });
  }

  private async cache(tokenHash: string, session: CachedSession): Promise<boolean> {
    const cached = await this.redis
      .set(cacheKey(tokenHash), JSON.stringify(session), 'EX', cacheSeconds)
      .then(
        () => true,
        () => false,
      );
    if ((await this.prisma.session.count({ where: { id: session.id } })) > 0) return true;
    if (cached) await this.evict([tokenHash]);
    return false;
  }
}
