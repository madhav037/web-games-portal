import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';

const countedFrom = 20;
const cacheSeconds = 60;
const cacheKey = (gameId: string) => `rating-totals:${gameId}`;

@Injectable()
export class RatingTotals implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
  ) {}

  async likedPercent(gameId: string): Promise<number | null> {
    const cached = await this.redis.get(cacheKey(gameId)).catch(() => undefined);
    if (cached !== undefined && cached !== null) return JSON.parse(cached) as number | null;
    const [{ likes, total }] = await this.prisma.$queryRaw<[{ likes: number; total: number }]>`
      select count(*) filter (where value = 1)::int as likes, count(*)::int as total
      from ratings where game_id = ${gameId}::uuid`;
    const percent = total < countedFrom ? null : Math.round((likes * 100) / total);
    await this.redis
      .set(cacheKey(gameId), JSON.stringify(percent), 'EX', cacheSeconds)
      .catch(() => undefined);
    return percent;
  }

  async forget(gameIds: string[]): Promise<void> {
    if (gameIds.length > 0) await this.redis.del(...gameIds.map(cacheKey)).catch(() => undefined);
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
