import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Clock } from '../../common/clock.js';
import { writeForLiveAccount } from '../../common/live-account.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import type { ActiveSession } from '../auth/sessions.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { FriendPresence } from '../friends/friend-presence.js';
import type { OwnRatingDto } from '../ratings/ratings.dto.js';
import { RatingsService } from '../ratings/ratings.service.js';
import type { LibraryDto } from './library.dto.js';

const libraryWrites = { name: 'library-writes', max: 60, windowSeconds: 60 };
const recentlyPlayedShown = 24;

@Injectable()
export class LibraryService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly rateLimiter: RateLimiter,
    private readonly clock: Clock,
    private readonly ratings: RatingsService,
    private readonly presence: FriendPresence,
  ) {}

  async read(userId: string): Promise<LibraryDto> {
    // shortcut: every Favorite in one answer, add a cursor once Accounts keep hundreds of them
    const favorites = await this.prisma.favorite.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { gameId: 'desc' }],
      select: { gameId: true },
    });
    const history = await this.prisma.playHistory.findMany({
      where: { userId, game: { status: 'active' } },
      orderBy: [{ lastPlayedAt: 'desc' }, { gameId: 'desc' }],
      take: recentlyPlayedShown,
      select: { gameId: true },
    });
    const [favoriteGames, recentlyPlayed] = await Promise.all([
      this.catalog.activeGames(favorites.map(({ gameId }) => gameId)),
      this.catalog.activeGames(history.map(({ gameId }) => gameId)),
    ]);
    return { favorites: favoriteGames, recentlyPlayed };
  }

  async played(userId: string, slug: string): Promise<void> {
    await this.rateLimiter.hit(libraryWrites, userId);
    const gameId = await this.catalog.activeGameId(slug);
    const lastPlayedAt = this.clock.now();
    await writeForLiveAccount(this.prisma, userId, (db) =>
      db.playHistory.upsert({
        where: { userId_gameId: { userId, gameId } },
        create: { userId, gameId, lastPlayedAt, playCount: 1 },
        update: { lastPlayedAt, playCount: { increment: 1 } },
      }),
    );
    await this.presence.signal(userId, 'playing', gameId);
  }

  async merge(
    { userId, startedAt }: ActiveSession,
    recentlyPlayed: string[],
    guestRatings: OwnRatingDto[] = [],
  ): Promise<LibraryDto> {
    await this.rateLimiter.hit(libraryWrites, userId);
    const gameIds = await this.catalog.activeGameIds([...new Set(recentlyPlayed)]);
    const playedAt = gameIds.map((_, order) => new Date(startedAt.getTime() - order));
    const rated = await writeForLiveAccount(this.prisma, userId, async (db) => {
      await db.$executeRaw`
        insert into play_history (user_id, game_id, last_played_at, play_count)
        select ${userId}::uuid, game_id, played_at, 1
        from unnest(${gameIds}::uuid[], ${playedAt}::timestamptz[]) as device(game_id, played_at)
        on conflict (user_id, game_id) do update
          set last_played_at = excluded.last_played_at, updated_at = now()
          where play_history.last_played_at < excluded.last_played_at`;
      return this.ratings.fillUnrated(db, userId, guestRatings);
    });
    await this.ratings.forgetTotals(rated);
    return this.read(userId);
  }

  async addFavorite(userId: string, slug: string): Promise<void> {
    await this.rateLimiter.hit(libraryWrites, userId);
    const gameId = await this.catalog.activeGameId(slug);
    await writeForLiveAccount(this.prisma, userId, (db) =>
      db.favorite.createMany({ data: [{ userId, gameId }], skipDuplicates: true }),
    );
  }

  async removeFavorite(userId: string, slug: string): Promise<void> {
    await this.rateLimiter.hit(libraryWrites, userId);
    await this.prisma.favorite.deleteMany({ where: { userId, game: { slug } } });
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
