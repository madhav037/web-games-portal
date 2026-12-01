import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { type CategorySlug, categorySlugList, PrismaClient } from '@wgp/db';
import { AppError } from '../../common/errors.js';
import { Page } from '../../common/page.js';
import { decodeGameCursor, encodeGameCursor } from './game-cursor.js';
import type { CategoryDto } from './category.dto.js';
import type { GameDto, ListGamesQuery } from './game.dto.js';

const gameFields = {
  slug: true,
  title: true,
  embedUrl: true,
  thumbnailUrl: true,
  publishedAt: true,
} as const;

const isCategorySlug = (slug: string): slug is CategorySlug =>
  (categorySlugList as readonly string[]).includes(slug);

@Injectable()
export class CatalogService implements OnModuleDestroy {
  constructor(private readonly prisma: PrismaClient) {}

  async listGames({ cursor, limit }: ListGamesQuery): Promise<Page<GameDto>> {
    const after = cursor === undefined ? undefined : decodeGameCursor(cursor);
    const rows = await this.prisma.game.findMany({
      where: {
        status: 'active',
        ...(after && {
          OR: [
            { publishedAt: { lt: after.publishedAt } },
            { publishedAt: after.publishedAt, id: { lt: after.id } },
          ],
        }),
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, ...gameFields },
    });
    const games = rows.slice(0, limit);
    const last = games.at(-1);
    return new Page(
      games.map(({ slug, title, embedUrl, thumbnailUrl, publishedAt }) => ({
        slug,
        title,
        embedUrl,
        thumbnailUrl,
        publishedAt,
      })),
      rows.length > limit && last ? encodeGameCursor(last) : null,
    );
  }

  async getGame(slug: string): Promise<GameDto> {
    const game = await this.prisma.game.findFirst({
      where: { slug, status: 'active' },
      select: gameFields,
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    return game;
  }

  async listCategories(): Promise<Page<CategoryDto>> {
    const rows = await this.prisma.category.findMany({
      select: { slug: true, name: true },
      orderBy: { name: 'asc' },
    });
    return new Page(
      rows.filter((row): row is CategoryDto => isCategorySlug(row.slug)),
      null,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
