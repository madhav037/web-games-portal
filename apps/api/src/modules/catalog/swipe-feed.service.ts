import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { Page } from '../../common/page.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import { categoriesBySize, gameFields, mostSpecificFirst } from './catalog.service.js';
import { GameImages } from './game-images.js';
import type { SwipeGameDto } from './game.dto.js';
import { popular, rankingCacheSeconds } from './rankings.js';

const swipeFeedLimit = 20;
const cacheKey = 'swipe-feed';

const inSwipeFeed = {
  status: 'active',
  swipeFeedApproved: true,
  playsOnPhone: true,
  OR: [{ orientation: null }, { orientation: { not: 'landscape' } }],
} as const satisfies Prisma.GameWhereInput;

const utcDate = (now: Date) => now.toISOString().slice(0, 10);

@Injectable()
export class SwipeFeedService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly gameImages: GameImages,
    private readonly ratingTotals: RatingTotals,
  ) {}

  async list(now = new Date()): Promise<Page<SwipeGameDto>> {
    const hit = await this.redis.get(cacheKey).catch(() => null);
    const ids = hit === null ? await this.order(now) : (JSON.parse(hit) as string[]);
    if (hit === null) {
      await this.redis
        .set(cacheKey, JSON.stringify(ids), 'EX', rankingCacheSeconds)
        .catch(() => undefined);
    }
    return new Page(await this.stillInFeed(ids), null);
  }

  async forget(): Promise<void> {
    await this.redis.del(cacheKey).catch(() => undefined);
  }

  private async order(now: Date): Promise<string[]> {
    const today = utcDate(now);
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      select g.id from games g
      left join game_stats_daily s on s.game_id = g.id
        and s.date > ${today}::date - ${popular.days}::int and s.date <= ${today}::date
      where g.status = 'active' and g.swipe_feed_approved is true and g.plays_on_phone
        and g.orientation is distinct from 'landscape'
      group by g.id
      order by coalesce(sum(s.minutes), 0) desc, g.published_at desc, g.id desc
      limit ${swipeFeedLimit}`;
    return rows.map(({ id }) => id);
  }

  private async stillInFeed(ids: string[]): Promise<SwipeGameDto[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ids }, ...inSwipeFeed },
      select: {
        id: true,
        ...gameFields,
        howToPlay: true,
        howToPlayOverride: true,
        orientation: true,
        previewVideoUrl: true,
        categories: categoriesBySize,
      },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const games = ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    });
    return Promise.all(
      games.map(
        async ({
          id,
          howToPlay,
          howToPlayOverride,
          orientation,
          previewVideoUrl,
          categories,
          ...game
        }) => ({
          ...this.gameImages.of(game),
          category: mostSpecificFirst(categories)[0] ?? null,
          howToPlay: howToPlayOverride ?? howToPlay,
          orientation,
          previewVideoUrl,
          likedPercent: await this.ratingTotals.likedPercent(id),
        }),
      ),
    );
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
