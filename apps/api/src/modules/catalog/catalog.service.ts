import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { isCategorySlug, PrismaClient } from '@wgp/db';
import { AppError } from '../../common/errors.js';
import { Page } from '../../common/page.js';
import { decodeGameCursor, encodeGameCursor } from './game-cursor.js';
import type { CatalogSummaryDto } from './catalog-summary.dto.js';
import type { CategorySummaryDto } from './category.dto.js';
import type { TagDto } from './tag.dto.js';
import type {
  GameDetailDto,
  GameDto,
  ListGamesQuery,
  SearchGamesQuery,
  SimilarGameDto,
  SimilarGamesQuery,
} from './game.dto.js';

type SimilarGameRow = GameDto & { categorySlug: string | null; categoryName: string | null };

const gameFields = {
  slug: true,
  title: true,
  embedUrl: true,
  thumbnailUrl: true,
  publishedAt: true,
  featured: true,
} as const;

@Injectable()
export class CatalogService implements OnModuleDestroy {
  constructor(private readonly prisma: PrismaClient) {}

  async listGames({
    cursor,
    limit,
    category,
    tag,
    featured,
  }: ListGamesQuery): Promise<Page<GameDto>> {
    const after = cursor === undefined ? undefined : decodeGameCursor(cursor);
    const rows = await this.prisma.game.findMany({
      where: {
        status: 'active',
        ...(category && { categories: { some: { category: { slug: category } } } }),
        ...(tag && { tags: { some: { tag: { slug: tag } } } }),
        ...(featured !== undefined && { featured }),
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
      games.map(({ slug, title, embedUrl, thumbnailUrl, publishedAt, featured }) => ({
        slug,
        title,
        embedUrl,
        thumbnailUrl,
        publishedAt,
        featured,
      })),
      rows.length > limit && last ? encodeGameCursor(last) : null,
    );
  }

  async getTodaysPick(today = new Date()): Promise<GameDetailDto> {
    const featured = await this.prisma.game.findMany({
      where: { status: 'active', featured: true },
      orderBy: { id: 'asc' },
      select: { slug: true },
    });
    const day = Math.floor(today.getTime() / 86_400_000);
    const pick =
      featured[day % featured.length] ??
      (await this.prisma.game.findFirst({
        where: { status: 'active' },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        select: { slug: true },
      }));
    if (!pick) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    return this.getGame(pick.slug);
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
        categories: {
          select: {
            category: { select: { slug: true, name: true, _count: { select: { games: true } } } },
          },
        },
      },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const { categories, ...details } = game;
    return {
      ...details,
      categories: categories
        .map(({ category }) => category)
        .sort((a, b) => a._count.games - b._count.games || a.name.localeCompare(b.name))
        .flatMap(({ slug, name }) => (isCategorySlug(slug) ? [{ slug, name }] : [])),
    };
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
    const rows = await this.prisma.$queryRaw<SimilarGameRow[]>`
      with category_size as (
        select category_id, count(*) as games from game_categories group by category_id
      ),
      ranked as (
        select g.id, g.slug, g.title, g.embed_url, g.thumbnail_url, g.published_at, g.featured,
          3 * (select count(*) from game_categories gc
               where gc.game_id = g.id
                 and gc.category_id in (select category_id from game_categories where game_id = ${game.id}::uuid))
          + (select count(*) from game_tags gt
             where gt.game_id = g.id
               and gt.tag_id in (select tag_id from game_tags where game_id = ${game.id}::uuid)) as score
        from games g
        where g.status = 'active' and g.id <> ${game.id}::uuid
        order by score desc, g.published_at desc, g.id desc
        limit ${limit}
      )
      select r.slug, r.title, r.embed_url as "embedUrl", r.thumbnail_url as "thumbnailUrl",
        r.published_at as "publishedAt", r.featured, c.slug as "categorySlug", c.name as "categoryName"
      from ranked r
      left join lateral (
        select c.slug, c.name from game_categories gc
        join categories c on c.id = gc.category_id
        join category_size s on s.category_id = gc.category_id
        where gc.game_id = r.id
        order by s.games, c.name
        limit 1
      ) c on true
      order by r.score desc, r.published_at desc, r.id desc`;
    return new Page(
      rows.map(({ categorySlug, categoryName, ...listed }) => ({
        ...listed,
        category:
          categorySlug !== null && categoryName !== null && isCategorySlug(categorySlug)
            ? { slug: categorySlug, name: categoryName }
            : null,
      })),
      null,
    );
  }

  async listCategories(): Promise<Page<CategorySummaryDto>> {
    const rows = await this.prisma.$queryRaw<CategorySummaryDto[]>`
      select c.slug, c.name,
        (select count(*)::int from game_categories gc join games g on g.id = gc.game_id
         where gc.category_id = c.id and g.status = 'active') as "gameCount",
        (select g.thumbnail_url from game_categories gc join games g on g.id = gc.game_id
         where gc.category_id = c.id and g.status = 'active'
         order by (select count(*) from game_categories own where own.game_id = g.id),
           g.featured desc, g.published_at desc, g.id desc
         limit 1) as "thumbnailUrl"
      from categories c
      order by c.name`;
    return new Page(
      rows.filter((row) => isCategorySlug(row.slug)),
      null,
    );
  }

  async searchGames({ q, limit }: SearchGamesQuery): Promise<Page<GameDto>> {
    const rows = await this.prisma.$queryRaw<GameDto[]>`
      select g.slug, g.title, g.embed_url as "embedUrl", g.thumbnail_url as "thumbnailUrl",
        g.published_at as "publishedAt", g.featured
      from games g, websearch_to_tsquery('english', ${q}) query
      where g.status = 'active'
        and (to_tsvector('english', g.title || ' ' || coalesce(g.description, '')) @@ query
          or ${q} <% g.title)
      order by word_similarity(${q}, g.title) desc,
        ts_rank(to_tsvector('english', g.title || ' ' || coalesce(g.description, '')), query) desc,
        g.published_at desc, g.id desc
      limit ${limit}`;
    return new Page(rows, null);
  }

  async getTag(slug: string): Promise<TagDto> {
    const tag = await this.prisma.tag.findUnique({
      where: { slug },
      select: {
        slug: true,
        name: true,
        _count: { select: { games: { where: { game: { status: 'active' } } } } },
      },
    });
    if (!tag) throw new AppError('TAG_NOT_FOUND', 'Tag not found');
    return { slug: tag.slug, name: tag.name, gameCount: tag._count.games };
  }

  async summarise(): Promise<CatalogSummaryDto> {
    return { gameCount: await this.prisma.game.count({ where: { status: 'active' } }) };
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
