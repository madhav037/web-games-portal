import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';
import { Page } from '../../common/page.js';
import { sha256 } from '../auth/secret-token.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import {
  categoriesBySize,
  gameFields,
  mostSpecificFirst,
  utcDayNumber,
} from './catalog.service.js';
import { GameImages } from './game-images.js';
import type { SwipeGameDto } from './game.dto.js';
import { popular, rankingCacheSeconds } from './rankings.js';

const mostPlayedPlaces = 10;
const rotatingPlaces = 10;
const swipeFeedLimit = mostPlayedPlaces + rotatingPlaces;

const inSwipeFeed = {
  status: 'active',
  swipeFeedApproved: true,
  playsOnPhone: true,
  OR: [{ orientation: null }, { orientation: { not: 'landscape' } }],
} as const satisfies Prisma.GameWhereInput;

const utcDate = (now: Date) => now.toISOString().slice(0, 10);
const cacheKey = (now: Date) => `swipe-feed:${utcDate(now)}`;

function dailyList(ranked: string[], now: Date): string[] {
  if (ranked.length <= swipeFeedLimit) return ranked;
  const rest = ranked
    .slice(mostPlayedPlaces)
    .map((id) => ({ id, hash: sha256(id) }))
    .sort((a, b) => (a.hash < b.hash ? -1 : 1))
    .map(({ id }) => id);
  const start = (utcDayNumber(now) * rotatingPlaces) % rest.length;
  return [
    ...ranked.slice(0, mostPlayedPlaces),
    ...[...rest, ...rest].slice(start, start + rotatingPlaces),
  ];
}

@Injectable()
export class SwipeFeedService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly gameImages: GameImages,
    private readonly ratingTotals: RatingTotals,
    private readonly clock: Clock,
  ) {}

  async list(): Promise<Page<SwipeGameDto>> {
    const now = this.clock.now();
    const key = cacheKey(now);
    const hit = await this.redis.get(key).catch(() => null);
    const ids =
      hit === null ? dailyList(await this.ranked(now), now) : (JSON.parse(hit) as string[]);
    if (hit === null) {
      await this.redis
        .set(key, JSON.stringify(ids), 'EX', rankingCacheSeconds)
        .catch(() => undefined);
    }
    return new Page(await this.stillInFeed(ids), null);
  }

  async forget(): Promise<void> {
    await this.redis.del(cacheKey(this.clock.now())).catch(() => undefined);
  }

  private async ranked(now: Date): Promise<string[]> {
    const today = utcDate(now);
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      select g.id from games g
      left join game_stats_daily s on s.game_id = g.id
        and s.date > ${today}::date - ${popular.days}::int and s.date <= ${today}::date
      where g.status = 'active' and g.swipe_feed_approved is true and g.plays_on_phone
        and g.orientation is distinct from 'landscape'
      group by g.id
      order by coalesce(sum(s.minutes), 0) desc, g.published_at desc, g.id desc`;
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
