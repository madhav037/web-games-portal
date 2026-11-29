import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import { Page } from '../../common/page.js';
import { decodeGameCursor, encodeGameCursor } from './game-cursor.js';
import type { GameDto, ListGamesQuery } from './game.dto.js';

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
      select: {
        id: true,
        slug: true,
        title: true,
        embedUrl: true,
        thumbnailUrl: true,
        publishedAt: true,
      },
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

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
