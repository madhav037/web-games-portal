import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { Page } from '../../common/page.js';
import { gameFields } from './catalog.service.js';
import { GameImages } from './game-images.js';
import type { RankedGameDto } from './game.dto.js';
import { minimumQualifyingGames, popular, rankingCacheSeconds, trending } from './rankings.js';

interface RankedRow {
  id: string;
  plays: number;
  minutes: number;
  qualifying: number;
}

type Ranked = Omit<RankedRow, 'qualifying'>;

const utcDate = (now: Date) => now.toISOString().slice(0, 10);

const qualified = (rows: RankedRow[]): Ranked[] =>
  (rows[0]?.qualifying ?? 0) < minimumQualifyingGames
    ? []
    : rows.map(({ id, plays, minutes }) => ({ id, plays, minutes }));

@Injectable()
export class RankingsService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
    private readonly gameImages: GameImages,
  ) {}

  listPopular(limit: number, now = new Date()): Promise<Page<RankedGameDto>> {
    const today = utcDate(now);
    return this.cached('popular', limit, async () =>
      qualified(
        await this.prisma.$queryRaw<RankedRow[]>`
          select id, plays, minutes, count(*) over ()::int as qualifying from (
            select g.id, g.published_at, sum(s.plays)::int as plays, sum(s.minutes)::int as minutes
            from game_stats_daily s join games g on g.id = s.game_id
            where g.status = 'active'
              and s.date > ${today}::date - ${popular.days}::int and s.date <= ${today}::date
            group by g.id) window_stats
          where plays >= ${popular.minimumPlays}::int
          order by minutes desc, plays desc, published_at desc, id desc
          limit ${limit}`,
      ),
    );
  }

  listTrending(limit: number, now = new Date()): Promise<Page<RankedGameDto>> {
    const today = utcDate(now);
    return this.cached('trending', limit, async () =>
      qualified(
        await this.prisma.$queryRaw<RankedRow[]>`
          select id, plays, minutes, count(*) over ()::int as qualifying from (
            select g.id, g.published_at,
              coalesce(sum(s.plays) filter (where s.date > ${today}::date - ${trending.recentDays}::int), 0)::int as plays,
              coalesce(sum(s.minutes) filter (where s.date > ${today}::date - ${trending.recentDays}::int), 0)::int as minutes,
              coalesce(sum(s.plays) filter (where s.date <= ${today}::date - ${trending.recentDays}::int), 0)
                / ${trending.baselineDays}::numeric as baseline
            from game_stats_daily s join games g on g.id = s.game_id
            where g.status = 'active'
              and s.date > ${today}::date - ${trending.recentDays + trending.baselineDays}::int
              and s.date <= ${today}::date
            group by g.id) window_stats
          where plays >= ${trending.minimumPlays}::int
          order by plays / greatest(${trending.baselineFactor}::int * baseline, ${trending.scoreFloor}::int) desc,
            plays desc, published_at desc, id desc
          limit ${limit}`,
      ),
    );
  }

  private async cached(
    name: string,
    limit: number,
    rank: () => Promise<Ranked[]>,
  ): Promise<Page<RankedGameDto>> {
    const key = `rankings:${name}:${limit}`;
    const hit = await this.redis.get(key).catch(() => null);
    const ranked = hit === null ? await rank() : (JSON.parse(hit) as Ranked[]);
    if (hit === null) {
      await this.redis
        .set(key, JSON.stringify(ranked), 'EX', rankingCacheSeconds)
        .catch(() => undefined);
    }
    return new Page(await this.stillActive(ranked), null);
  }

  private async stillActive(ranked: Ranked[]): Promise<RankedGameDto[]> {
    if (ranked.length === 0) return [];
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ranked.map(({ id }) => id) }, status: 'active' },
      select: { id: true, ...gameFields },
    });
    const byId = new Map(rows.map(({ id, ...game }) => [id, this.gameImages.of(game)]));
    return ranked.flatMap(({ id, plays, minutes }) => {
      const game = byId.get(id);
      return game ? [{ ...game, plays, minutes }] : [];
    });
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
