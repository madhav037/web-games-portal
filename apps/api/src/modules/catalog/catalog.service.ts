import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { isCategorySlug, PrismaClient } from '@wgp/db';
import { AppError } from '../../common/errors.js';
import { Page } from '../../common/page.js';
import { decodeGameCursor, encodeGameCursor } from './game-cursor.js';
import type { CategoryDto } from './category.dto.js';
import type {
  GameDetailDto,
  GameDto,
  ListGamesQuery,
  SimilarGameDto,
  SimilarGamesQuery,
} from './game.dto.js';

const gameFields = {
  slug: true,
  title: true,
  embedUrl: true,
  thumbnailUrl: true,
  publishedAt: true,
} as const;

const categoriesBySize = {
  select: { category: { select: { slug: true, name: true, _count: { select: { games: true } } } } },
} as const;

type SizedCategory = { category: { slug: string; name: string; _count: { games: number } } };

function mostSpecificFirst(links: SizedCategory[]): CategoryDto[] {
  return links
    .map(({ category }) => category)
    .sort((a, b) => a._count.games - b._count.games || a.name.localeCompare(b.name))
    .flatMap(({ slug, name }) => (isCategorySlug(slug) ? [{ slug, name }] : []));
}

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

  async getGame(slug: string): Promise<GameDetailDto> {
    const game = await this.prisma.game.findFirst({
      where: { slug, status: 'active' },
      select: {
        ...gameFields,
        description: true,
        howToPlay: true,
        orientation: true,
        playsOnPhone: true,
        playsOnPc: true,
        hasInGamePurchases: true,
        categories: categoriesBySize,
      },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const { categories, ...details } = game;
    return { ...details, categories: mostSpecificFirst(categories) };
  }

  async listSimilarGames(
    slug: string,
    { limit }: SimilarGamesQuery,
  ): Promise<Page<SimilarGameDto>> {
    const game = await this.prisma.game.findFirst({
      where: { slug, status: 'active' },
      select: { id: true },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const ranked = await this.prisma.$queryRaw<{ id: string }[]>`
      with mine_c as (select category_id from game_categories where game_id = ${game.id}::uuid),
           mine_t as (select tag_id from game_tags where game_id = ${game.id}::uuid),
           score as (
             select game_id, sum(w) as s from (
               select gc.game_id, 3 as w from game_categories gc join mine_c using (category_id)
               union all
               select gt.game_id, 1 from game_tags gt join mine_t using (tag_id)
             ) shared group by game_id)
      select g.id from games g left join score on score.game_id = g.id
      where g.status = 'active' and g.id <> ${game.id}::uuid
      order by coalesce(score.s, 0) desc, g.published_at desc, g.id desc
      limit ${limit}`;
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ranked.map(({ id }) => id) } },
      select: { id: true, ...gameFields, categories: categoriesBySize },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    // shortcut: one ranked page of at most 48 Games with no cursor, page it when a "more like this" list needs more
    return new Page(
      ranked.flatMap(({ id }) => {
        const row = byId.get(id);
        if (!row) return [];
        const { slug, title, embedUrl, thumbnailUrl, publishedAt, categories } = row;
        return [
          {
            slug,
            title,
            embedUrl,
            thumbnailUrl,
            publishedAt,
            category: mostSpecificFirst(categories)[0] ?? null,
          },
        ];
      }),
      null,
    );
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
