import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { RateLimiter } from '../../common/rate-limiter.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { LibraryDto } from './library.dto.js';

const libraryWrites = { name: 'library-writes', max: 60, windowSeconds: 60 };

@Injectable()
export class LibraryService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly catalog: CatalogService,
    private readonly rateLimiter: RateLimiter,
  ) {}

  async read(userId: string): Promise<LibraryDto> {
    // shortcut: every Favorite in one answer, add a cursor once Accounts keep hundreds of them
    const favorites = await this.prisma.favorite.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { gameId: 'desc' }],
      select: { gameId: true },
    });
    return { favorites: await this.catalog.activeGames(favorites.map(({ gameId }) => gameId)) };
  }

  async addFavorite(userId: string, slug: string): Promise<void> {
    await this.rateLimiter.hit(libraryWrites, userId);
    const gameId = await this.catalog.activeGameId(slug);
    await this.prisma.favorite.createMany({ data: [{ userId, gameId }], skipDuplicates: true });
  }

  async removeFavorite(userId: string, slug: string): Promise<void> {
    await this.rateLimiter.hit(libraryWrites, userId);
    await this.prisma.favorite.deleteMany({ where: { userId, game: { slug } } });
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
