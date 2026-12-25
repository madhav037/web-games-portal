import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@wgp/db';
import { writeForLiveAccount } from '../../common/live-account.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { RatingTotals } from './rating-totals.js';
import type { OwnRatingDto, RatingValue } from './ratings.dto.js';

const ratingWrites = { name: 'rating-writes', max: 60, windowSeconds: 60 };

@Injectable()
export class RatingsService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly rateLimiter: RateLimiter,
    private readonly totals: RatingTotals,
  ) {}

  async rate(userId: string, slug: string, value: RatingValue): Promise<void> {
    await this.rateLimiter.hit(ratingWrites, userId);
    const gameId = await this.catalog.activeGameId(slug);
    await writeForLiveAccount(this.prisma, userId, async (db) => {
      const given = await db.$queryRaw<{ value: number }[]>`
        insert into ratings (user_id, game_id, value)
        values (${userId}::uuid, ${gameId}::uuid, ${value})
        on conflict (user_id, game_id) do update
          set value = excluded.value, updated_at = now()
          where ratings.value <> excluded.value
        returning value`;
      await this.countGiven(db, given);
    });
    await this.totals.forget([gameId]);
  }

  async unrate(userId: string, slug: string): Promise<void> {
    await this.rateLimiter.hit(ratingWrites, userId);
    const removed = await this.prisma.$queryRaw<{ gameId: string }[]>`
      delete from ratings r using games g
      where r.game_id = g.id and r.user_id = ${userId}::uuid and g.slug = ${slug}
      returning r.game_id as "gameId"`;
    await this.totals.forget(removed.map(({ gameId }) => gameId));
  }

  async fillUnrated(
    db: Prisma.TransactionClient,
    userId: string,
    ratings: OwnRatingDto[],
  ): Promise<string[]> {
    const ids = await this.catalog.activeGameIdsBySlug(ratings.map(({ slug }) => slug));
    const rows = ratings.flatMap(({ slug, value }) => {
      const gameId = ids.get(slug);
      return gameId === undefined ? [] : [{ userId, gameId, value }];
    });
    const added = await db.rating.createManyAndReturn({
      data: rows,
      skipDuplicates: true,
      select: { gameId: true, value: true },
    });
    await this.countGiven(db, added);
    return added.map(({ gameId }) => gameId);
  }

  forgetTotals(gameIds: string[]): Promise<void> {
    return this.totals.forget(gameIds);
  }

  async own(userId: string, slugs: string[]): Promise<OwnRatingDto[]> {
    const rows = await this.prisma.rating.findMany({
      where: { userId, game: { slug: { in: slugs }, status: 'active' } },
      select: { value: true, game: { select: { slug: true } } },
    });
    const bySlug = new Map(rows.map(({ value, game }) => [game.slug, value]));
    return slugs.flatMap((slug) => {
      const value = bySlug.get(slug);
      return value === 1 || value === -1 ? [{ slug, value }] : [];
    });
  }

  private async countGiven(
    db: Prisma.TransactionClient,
    given: { value: number }[],
  ): Promise<void> {
    if (given.length === 0) return;
    const likes = given.filter(({ value }) => value === 1).length;
    await db.$executeRaw`
      insert into site_stats_daily (date, likes, dislikes)
      values ((now() at time zone 'UTC')::date, ${likes}, ${given.length - likes})
      on conflict (date) do update
        set likes = coalesce(site_stats_daily.likes, 0) + excluded.likes,
          dislikes = coalesce(site_stats_daily.dislikes, 0) + excluded.dislikes,
          updated_at = now()`;
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
