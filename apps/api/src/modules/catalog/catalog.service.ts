import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { isCategorySlug, Prisma, PrismaClient } from '@wgp/db';
import { AppError } from '../../common/errors.js';
import { Page } from '../../common/page.js';
import { RatingTotals } from '../ratings/rating-totals.js';
import type {
  AdminGameDetailDto,
  AdminGameDto,
  GameTextBody,
  ListAdminGamesQuery,
} from './admin-game.dto.js';
import { decodeGameCursor, encodeGameCursor } from './game-cursor.js';
import {
  GameImages,
  type ImageFields,
  type SquareImageFields,
  type StoredArt,
} from './game-images.js';
import type { CatalogSummaryDto } from './catalog-summary.dto.js';
import type { CategoryDto, CategorySummaryDto } from './category.dto.js';
import type { ListTagsQuery, TagDto } from './tag.dto.js';
import { decodeTagCursor, encodeTagCursor } from './tag-cursor.js';
import type {
  GameDetailDto,
  GameDto,
  ListGamesQuery,
  SearchGamesQuery,
  SimilarGameDto,
  SimilarGamesQuery,
} from './game.dto.js';

export const gameFields = {
  slug: true,
  title: true,
  embedUrl: true,
  thumbnailUrl: true,
  thumbnailKey: true,
  squareThumbnailUrl: true,
  squareThumbnailKey: true,
  publishedAt: true,
  updatedAt: true,
  featured: true,
} as const;

const adminGameFields = {
  slug: true,
  title: true,
  thumbnailUrl: true,
  thumbnailKey: true,
  status: true,
  hiddenReason: true,
  featured: true,
  sameScreenTwoPlayer: true,
  updatedAt: true,
} as const;

export type GameChange = { gameId: string; changed: boolean };

const categoriesBySize = {
  select: { category: { select: { slug: true, name: true, _count: { select: { games: true } } } } },
} as const;

const tagFields = {
  slug: true,
  name: true,
  _count: { select: { games: { where: { game: { status: 'active' } } } } },
} as const;

type CountedTag = { slug: string; name: string; _count: { games: number } };

const toTagDto = ({ slug, name, _count }: CountedTag): TagDto => ({
  slug,
  name,
  gameCount: _count.games,
});

const gameColumns = Prisma.sql`g.slug, g.title, g.embed_url as "embedUrl", g.thumbnail_url as "thumbnailUrl",
  g.thumbnail_key as "thumbnailKey", g.square_thumbnail_url as "squareThumbnailUrl",
  g.square_thumbnail_key as "squareThumbnailKey", g.published_at as "publishedAt", g.updated_at as "updatedAt", g.featured`;

const searchDocument = Prisma.sql`to_tsvector('english', g.title || ' ' || coalesce(g.description, ''))`;

type GameRow = Omit<GameDto, keyof ImageFields | keyof SquareImageFields> & StoredArt;

type CategoryRow = Omit<CategorySummaryDto, keyof ImageFields> & {
  wideUrl: string | null;
  wideKey: string | null;
  squareUrl: string | null;
  squareKey: string | null;
};

const gameRow = ({
  slug,
  title,
  embedUrl,
  thumbnailUrl,
  thumbnailKey,
  squareThumbnailUrl,
  squareThumbnailKey,
  publishedAt,
  updatedAt,
  featured,
}: GameRow): GameRow => ({
  slug,
  title,
  embedUrl,
  thumbnailUrl,
  thumbnailKey,
  squareThumbnailUrl,
  squareThumbnailKey,
  publishedAt,
  updatedAt,
  featured,
});

type SizedCategory = { category: { slug: string; name: string; _count: { games: number } } };

function mostSpecificFirst(links: SizedCategory[]): CategoryDto[] {
  return links
    .map(({ category }) => category)
    .sort((a, b) => a._count.games - b._count.games || a.name.localeCompare(b.name))
    .flatMap(({ slug, name }) => (isCategorySlug(slug) ? [{ slug, name }] : []));
}

@Injectable()
export class CatalogService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly ratingTotals: RatingTotals,
    private readonly gameImages: GameImages,
  ) {}

  async listGames({
    cursor,
    limit,
    category,
    tag,
    featured,
    sameScreen,
  }: ListGamesQuery): Promise<Page<GameDto>> {
    const after = cursor === undefined ? undefined : decodeGameCursor(cursor);
    const rows = await this.prisma.game.findMany({
      where: {
        status: 'active',
        ...(category && { categories: { some: { category: { slug: category } } } }),
        ...(tag && { tags: { some: { tag: { slug: tag } } } }),
        ...(featured !== undefined && { featured }),
        ...(sameScreen !== undefined && { sameScreenTwoPlayer: sameScreen }),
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
      games.map((game) => this.gameImages.of(gameRow(game))),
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
        id: true,
        ...gameFields,
        description: true,
        howToPlay: true,
        descriptionOverride: true,
        howToPlayOverride: true,
        orientation: true,
        playsOnPhone: true,
        playsOnPc: true,
        hasInGamePurchases: true,
        categories: categoriesBySize,
      },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const { id, categories, descriptionOverride, howToPlayOverride, ...details } = game;
    return {
      ...this.gameImages.of(details),
      shareImageUrl: this.gameImages.shareImageUrl(details.thumbnailKey),
      description: descriptionOverride ?? details.description,
      howToPlay: howToPlayOverride ?? details.howToPlay,
      categories: mostSpecificFirst(categories),
      likedPercent: await this.ratingTotals.likedPercent(id),
    };
  }

  async activeGameId(slug: string): Promise<string> {
    const game = await this.prisma.game.findFirst({
      where: { slug, status: 'active' },
      select: { id: true },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    return game.id;
  }

  async activeGameIds(slugs: string[]): Promise<string[]> {
    const bySlug = await this.activeGameIdsBySlug(slugs);
    return slugs.flatMap((slug) => bySlug.get(slug) ?? []);
  }

  async activeGameIdsBySlug(slugs: string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.game.findMany({
      where: { slug: { in: slugs }, status: 'active' },
      select: { id: true, slug: true },
    });
    return new Map(rows.map(({ id, slug }) => [slug, id]));
  }

  async activeGames(ids: string[]): Promise<GameDto[]> {
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ids }, status: 'active' },
      select: { id: true, ...gameFields },
    });
    const byId = new Map(rows.map(({ id, ...game }) => [id, this.gameImages.of(game)]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  async gameSlug(id: string): Promise<string> {
    const { slug } = await this.prisma.game.findUniqueOrThrow({
      where: { id },
      select: { slug: true },
    });
    return slug;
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
        return [
          {
            ...this.gameImages.of(gameRow(row)),
            category: mostSpecificFirst(row.categories)[0] ?? null,
          },
        ];
      }),
      null,
    );
  }

  async listCategories(): Promise<Page<CategorySummaryDto>> {
    const rows = await this.prisma.$queryRaw<CategoryRow[]>`
      select c.slug, c.name,
        (select count(*)::int from game_categories gc join games g on g.id = gc.game_id
         where gc.category_id = c.id and g.status = 'active') as "gameCount",
        art.thumbnail_url as "wideUrl", art.thumbnail_key as "wideKey",
        art.square_thumbnail_url as "squareUrl", art.square_thumbnail_key as "squareKey"
      from categories c
      left join lateral (
        select g.thumbnail_url, g.thumbnail_key, g.square_thumbnail_url, g.square_thumbnail_key
        from game_categories gc join games g on g.id = gc.game_id
        where gc.category_id = c.id and g.status = 'active'
        order by (select count(*) from game_categories own where own.game_id = g.id),
          g.featured desc, g.published_at desc, g.id desc
        limit 1) art on true
      order by c.name`;
    return new Page(
      rows
        .filter((row) => isCategorySlug(row.slug))
        .map(({ wideUrl, wideKey, squareUrl, squareKey, ...category }) => {
          const thumbnailUrl = squareUrl ?? wideUrl;
          if (thumbnailUrl === null) {
            return { ...category, thumbnailUrl: null, thumbnailSrcSet: null };
          }
          return {
            ...category,
            ...this.gameImages.wide({
              thumbnailUrl,
              thumbnailKey: squareUrl === null ? wideKey : squareKey,
            }),
          };
        }),
      null,
    );
  }

  async searchGames({ q, limit }: SearchGamesQuery): Promise<Page<GameDto>> {
    const rows = await this.prisma.$queryRaw<GameRow[]>`
      select ${gameColumns}
      from games g, websearch_to_tsquery('english', ${q}) query
      where g.status = 'active' and (${searchDocument} @@ query or ${q} <% g.title)
      order by word_similarity(${q}, g.title) desc, ts_rank(${searchDocument}, query) desc,
        g.published_at desc, g.id desc
      limit ${limit}`;
    const games = rows.length > 0 ? rows : await this.searchAnyWord(q, limit);
    return new Page(
      games.map((game) => this.gameImages.of(game)),
      null,
    );
  }

  private async searchAnyWord(q: string, limit: number): Promise<GameRow[]> {
    const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    if (words.length < 2) return [];
    const titleScore = Prisma.join(
      words.map(
        (word, index) =>
          Prisma.sql`case when to_tsvector('english', g.title) @@ plainto_tsquery('english', ${word}) then ${2 ** (words.length - index)} else 0 end`,
      ),
      ' + ',
    );
    return this.prisma.$queryRaw<GameRow[]>`
      select ${gameColumns}
      from games g, websearch_to_tsquery('english', ${words.join(' or ')}) query
      where g.status = 'active' and ${searchDocument} @@ query
      order by ${titleScore} desc, ts_rank(${searchDocument}, query) desc,
        g.published_at desc, g.id desc
      limit ${limit}`;
  }

  async getRandomGame(): Promise<GameDto> {
    // shortcut: order by random() sorts every active Game, switch to a sampled pick past about 100k Games
    const [game] = await this.prisma.$queryRaw<GameRow[]>`
      select ${gameColumns} from games g where g.status = 'active' order by random() limit 1`;
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    return this.gameImages.of(game);
  }

  async listTags({ cursor, limit }: ListTagsQuery): Promise<Page<TagDto>> {
    const after = cursor === undefined ? undefined : decodeTagCursor(cursor);
    const rows = await this.prisma.tag.findMany({
      where: after === undefined ? {} : { slug: { gt: after } },
      orderBy: { slug: 'asc' },
      take: limit + 1,
      select: tagFields,
    });
    const tags = rows.slice(0, limit);
    const last = tags.at(-1);
    return new Page(
      tags.map(toTagDto),
      rows.length > limit && last ? encodeTagCursor(last.slug) : null,
    );
  }

  async getTag(slug: string): Promise<TagDto> {
    const tag = await this.prisma.tag.findUnique({ where: { slug }, select: tagFields });
    if (!tag) throw new AppError('TAG_NOT_FOUND', 'Tag not found');
    return toTagDto(tag);
  }

  async summarise(): Promise<CatalogSummaryDto> {
    return { gameCount: await this.prisma.game.count({ where: { status: 'active' } }) };
  }

  async listAllGames({
    cursor,
    limit,
    q,
    status,
    featured,
    sameScreen,
  }: ListAdminGamesQuery): Promise<Page<AdminGameDto>> {
    const after = cursor === undefined ? undefined : decodeGameCursor(cursor);
    const rows = await this.prisma.game.findMany({
      where: {
        ...(status && { status }),
        ...(featured !== undefined && { featured }),
        ...(sameScreen !== undefined && { sameScreenTwoPlayer: sameScreen }),
        ...(q && {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { slug: { contains: q, mode: 'insensitive' } },
          ],
        }),
        ...(after && {
          AND: {
            OR: [
              { publishedAt: { lt: after.publishedAt } },
              { publishedAt: after.publishedAt, id: { lt: after.id } },
            ],
          },
        }),
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, publishedAt: true, ...adminGameFields },
    });
    const games = rows.slice(0, limit);
    const last = games.at(-1);
    return new Page(
      games.map(
        ({
          slug,
          title,
          thumbnailUrl,
          thumbnailKey,
          status,
          hiddenReason,
          featured,
          sameScreenTwoPlayer,
          updatedAt,
        }) =>
          this.gameImages.wide({
            slug,
            title,
            thumbnailUrl,
            thumbnailKey,
            status,
            hiddenReason,
            featured,
            sameScreenTwoPlayer,
            updatedAt,
          }),
      ),
      rows.length > limit && last ? encodeGameCursor(last) : null,
    );
  }

  async gamesForAdmin(ids: string[]): Promise<Map<string, AdminGameDto>> {
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ids } },
      select: { id: true, ...adminGameFields },
    });
    return new Map(rows.map(({ id, ...game }) => [id, this.gameImages.wide(game)]));
  }

  async anyGame(slug: string): Promise<Omit<AdminGameDetailDto, 'publicUrl'>> {
    const game = await this.prisma.game.findUnique({
      where: { slug },
      select: {
        ...adminGameFields,
        description: true,
        howToPlay: true,
        descriptionOverride: true,
        howToPlayOverride: true,
        feed: true,
      },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const { feed, ...details } = game;
    return { ...this.gameImages.wide(details), feedName: feed.name };
  }

  async hideGame(db: Prisma.TransactionClient, slug: string): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const { count } = await db.game.updateMany({
      where: {
        id: gameId,
        OR: [{ status: { not: 'hidden' } }, { hiddenReason: { not: 'manual' } }],
      },
      data: { status: 'hidden', hiddenReason: 'manual', featured: false },
    });
    return { gameId, changed: count > 0 };
  }

  async showGame(db: Prisma.TransactionClient, slug: string): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const { count } = await db.game.updateMany({
      where: { id: gameId, status: 'hidden', hiddenReason: 'manual' },
      data: { status: 'active', hiddenReason: null },
    });
    if (count > 0) return { gameId, changed: true };
    await this.requireActive(db, gameId, 'Only a Game hidden by an admin can be shown again here');
    return { gameId, changed: false };
  }

  async featureGame(db: Prisma.TransactionClient, slug: string): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const { count } = await db.game.updateMany({
      where: { id: gameId, status: 'active', featured: false },
      data: { featured: true },
    });
    if (count > 0) return { gameId, changed: true };
    await this.requireActive(db, gameId, 'Only an active Game can be featured');
    return { gameId, changed: false };
  }

  async unfeatureGame(db: Prisma.TransactionClient, slug: string): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const { count } = await db.game.updateMany({
      where: { id: gameId, featured: true },
      data: { featured: false },
    });
    return { gameId, changed: count > 0 };
  }

  private async requireActive(
    db: Prisma.TransactionClient,
    gameId: string,
    message: string,
  ): Promise<void> {
    const { status } = await db.game.findUniqueOrThrow({
      where: { id: gameId },
      select: { status: true },
    });
    if (status !== 'active') throw new AppError('GAME_STATUS_LOCKED', message);
  }

  async setGameText(
    db: Prisma.TransactionClient,
    slug: string,
    { description, howToPlay }: GameTextBody,
  ): Promise<GameChange> {
    const game = await db.game.findUnique({
      where: { slug },
      select: { id: true, descriptionOverride: true, howToPlayOverride: true },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const changed =
      game.descriptionOverride !== description || game.howToPlayOverride !== howToPlay;
    if (changed) {
      await db.game.update({
        where: { id: game.id },
        data: { descriptionOverride: description, howToPlayOverride: howToPlay },
      });
    }
    return { gameId: game.id, changed };
  }

  async setSameScreenTwoPlayer(
    db: Prisma.TransactionClient,
    slug: string,
    sameScreen: boolean,
  ): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const { count } = await db.game.updateMany({
      where: {
        id: gameId,
        OR: [
          { sameScreenTwoPlayer: !sameScreen },
          { sameScreenTwoPlayerOverride: { not: sameScreen } },
          { sameScreenTwoPlayerOverride: null },
        ],
      },
      data: { sameScreenTwoPlayer: sameScreen, sameScreenTwoPlayerOverride: sameScreen },
    });
    return { gameId, changed: count > 0 };
  }

  async gameIdOf(db: Prisma.TransactionClient, slug: string): Promise<string> {
    const game = await db.game.findUnique({ where: { slug }, select: { id: true } });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    return game.id;
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
