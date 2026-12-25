import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import {
  gamesLikeLimit,
  type GameStatus,
  indexableMatchCount,
  isCategorySlug,
  listIndexableGamesLikePages,
  Prisma,
  PrismaClient,
  rankSimilarGames,
  swipeFeedChecks,
  type SwipeFeedTurnedDownReason,
} from '@wgp/db';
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
import { popular } from './rankings.js';
import { decodeTagCursor, encodeTagCursor } from './tag-cursor.js';
import {
  storedTurnedDownReason,
  type TurnedDownReasonKey,
  turnedDownReasonKey,
} from './turned-down-reasons.js';
import type {
  GameDetailDto,
  GameDto,
  GamesLikeDto,
  GamesLikePageDto,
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
  hiddenWhileBroken: true,
  featured: true,
  sameScreenTwoPlayer: true,
  swipeFeedSuggested: true,
  swipeFeedApproved: true,
  swipeFeedTurnedDownReason: true,
  updatedAt: true,
} as const;

const returnedBroken = { status: 'broken', hiddenWhileBroken: true } as const;

function adminView<
  Row extends {
    status: GameStatus;
    hiddenWhileBroken: boolean;
    swipeFeedTurnedDownReason: SwipeFeedTurnedDownReason | null;
  },
>(row: Row) {
  const { hiddenWhileBroken, swipeFeedTurnedDownReason: reason, ...game } = row;
  return {
    ...game,
    needsCheck: row.status === 'broken' && hiddenWhileBroken,
    swipeFeedTurnedDownReason: reason && turnedDownReasonKey[reason],
  };
}

const swipeFeedFilters = {
  suggested: { swipeFeedSuggested: true, swipeFeedApproved: null },
  approved: { swipeFeedApproved: true },
  declined: { swipeFeedApproved: false },
} satisfies Record<NonNullable<ListAdminGamesQuery['swipeFeed']>, Prisma.GameWhereInput>;

export type GameChange = { gameId: string; changed: boolean };

const likeLiteral = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export const categoriesBySize = {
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

const similarGameFields = {
  id: true,
  ...gameFields,
  playsOnPhone: true,
  playsOnPc: true,
  categories: categoriesBySize,
} as const;

type SimilarGameRow = Prisma.GameGetPayload<{ select: typeof similarGameFields }>;

export function mostSpecificFirst(links: SizedCategory[]): CategoryDto[] {
  return links
    .map(({ category }) => category)
    .sort((a, b) => a._count.games - b._count.games || a.name.localeCompare(b.name))
    .flatMap(({ slug, name }) => (isCategorySlug(slug) ? [{ slug, name }] : []));
}

export const utcDayNumber = (now: Date) => Math.floor(now.getTime() / 86_400_000);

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
    const pick =
      featured[utcDayNumber(today) % featured.length] ??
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
    const [likedPercent, gamesLikePages] = await Promise.all([
      this.ratingTotals.likedPercent(id),
      listIndexableGamesLikePages(this.prisma, { gameIds: [id], limit: 1 }),
    ]);
    return {
      ...this.gameImages.of(details),
      shareImageUrl: this.gameImages.shareImageUrl(details.thumbnailKey),
      description: descriptionOverride ?? details.description,
      howToPlay: howToPlayOverride ?? details.howToPlay,
      categories: mostSpecificFirst(categories),
      likedPercent,
      hasGamesLikePage: gamesLikePages.length > 0,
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
    const byId = await this.activeGamesById(ids);
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  async activeGamesById(ids: string[]): Promise<Map<string, GameDto>> {
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ids }, status: 'active' },
      select: { id: true, ...gameFields },
    });
    return new Map(rows.map(({ id, ...game }) => [id, this.gameImages.of(game)]));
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
    const { games } = await rankSimilarGames(this.prisma, await this.activeGameId(slug), {
      limit,
      minScore: 0,
      playWindow: popular,
    });
    const rows = await this.similarGameRows(games.map(({ id }) => id));
    // shortcut: one ranked page of at most 48 Games with no cursor, page it when a "more like this" list needs more
    return new Page(
      games.flatMap(({ id }) => {
        const row = rows.get(id);
        return row ? [this.similarGame(row)] : [];
      }),
      null,
    );
  }

  async getGamesLike(slug: string): Promise<GamesLikeDto> {
    const game = await this.prisma.game.findFirst({
      where: { slug, status: 'active' },
      select: {
        id: true,
        slug: true,
        title: true,
        thumbnailUrl: true,
        thumbnailKey: true,
        categories: categoriesBySize,
        tags: { select: { tag: { select: tagFields } } },
      },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const { matchCount, games } = await rankSimilarGames(this.prisma, game.id, {
      limit: gamesLikeLimit,
      playWindow: popular,
    });
    if (matchCount === 0) throw new AppError('GAME_NOT_FOUND', 'Game has no close match');
    const rows = await this.similarGameRows(games.map(({ id }) => id));
    return {
      game: {
        slug: game.slug,
        title: game.title,
        thumbnailUrl: this.gameImages.wide({
          thumbnailUrl: game.thumbnailUrl,
          thumbnailKey: game.thumbnailKey,
        }).thumbnailUrl,
        categories: mostSpecificFirst(game.categories),
        tags: game.tags
          .map(({ tag }) => tag)
          .sort((a, b) => a._count.games - b._count.games || a.name.localeCompare(b.name))
          .map(toTagDto),
      },
      matchCount,
      indexable: matchCount >= indexableMatchCount,
      games: games.flatMap(({ id, minutesThisWeek, sharedCategories, sharedTags }) => {
        const row = rows.get(id);
        if (!row) return [];
        return [
          {
            ...this.similarGame(row),
            sharedCategories: sharedCategories.flatMap(({ slug, name }) =>
              isCategorySlug(slug) ? [{ slug, name }] : [],
            ),
            sharedTags,
            playsOnPhone: row.playsOnPhone,
            playsOnPc: row.playsOnPc,
            minutesThisWeek,
          },
        ];
      }),
    };
  }

  async listGamesLikePages({ cursor, limit }: ListTagsQuery): Promise<Page<GamesLikePageDto>> {
    const afterSlug = cursor === undefined ? undefined : decodeTagCursor(cursor);
    const rows = await listIndexableGamesLikePages(this.prisma, { afterSlug, limit: limit + 1 });
    const pages = rows.slice(0, limit).map(({ slug, updatedAt }) => ({ slug, updatedAt }));
    const last = pages.at(-1);
    return new Page(pages, rows.length > limit && last ? encodeTagCursor(last.slug) : null);
  }

  private similarGame(row: SimilarGameRow): SimilarGameDto {
    return {
      ...this.gameImages.of(gameRow(row)),
      category: mostSpecificFirst(row.categories)[0] ?? null,
    };
  }

  private async similarGameRows(ids: string[]): Promise<Map<string, SimilarGameRow>> {
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ids } },
      select: similarGameFields,
    });
    return new Map(rows.map((row) => [row.id, row]));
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
          Prisma.sql`case when to_tsvector('english', g.title) @@ plainto_tsquery('english', ${word}) then power(2, ${words.length - index}) else 0 end`,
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
    needsCheck,
    featured,
    sameScreen,
    swipeFeed,
  }: ListAdminGamesQuery): Promise<Page<AdminGameDto>> {
    const after = cursor === undefined ? undefined : decodeGameCursor(cursor);
    const rows = await this.prisma.game.findMany({
      where: {
        ...(status && { status }),
        ...(needsCheck === false && { NOT: returnedBroken }),
        ...(featured !== undefined && { featured }),
        ...(sameScreen !== undefined && { sameScreenTwoPlayer: sameScreen }),
        ...(swipeFeed && swipeFeedFilters[swipeFeed]),
        ...(q && {
          OR: [
            { title: { contains: likeLiteral(q), mode: 'insensitive' } },
            { slug: { contains: likeLiteral(q), mode: 'insensitive' } },
          ],
        }),
        AND: [
          ...(needsCheck === true ? [returnedBroken] : []),
          ...(after
            ? [
                {
                  OR: [
                    { publishedAt: { lt: after.publishedAt } },
                    { publishedAt: after.publishedAt, id: { lt: after.id } },
                  ],
                },
              ]
            : []),
        ],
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
          hiddenWhileBroken,
          featured,
          sameScreenTwoPlayer,
          swipeFeedSuggested,
          swipeFeedApproved,
          swipeFeedTurnedDownReason,
          updatedAt,
        }) =>
          this.gameImages.wide(
            adminView({
              slug,
              title,
              thumbnailUrl,
              thumbnailKey,
              status,
              hiddenReason,
              hiddenWhileBroken,
              featured,
              sameScreenTwoPlayer,
              swipeFeedSuggested,
              swipeFeedApproved,
              swipeFeedTurnedDownReason,
              updatedAt,
            }),
          ),
      ),
      rows.length > limit && last ? encodeGameCursor(last) : null,
    );
  }

  async gamesForAdmin(ids: string[]): Promise<Map<string, AdminGameDto>> {
    const rows = await this.prisma.game.findMany({
      where: { id: { in: ids } },
      select: { id: true, ...adminGameFields },
    });
    return new Map(rows.map(({ id, ...game }) => [id, this.gameImages.wide(adminView(game))]));
  }

  async anyGame(slug: string): Promise<Omit<AdminGameDetailDto, 'publicUrl'>> {
    const game = await this.prisma.game.findUnique({
      where: { slug },
      select: {
        ...adminGameFields,
        swipeFeedRank: true,
        description: true,
        howToPlay: true,
        descriptionOverride: true,
        howToPlayOverride: true,
        playsOnPhone: true,
        orientation: true,
        feed: { select: { name: true } },
        tags: { select: { tag: { select: { slug: true } } } },
        categories: { select: { category: { select: { slug: true } } } },
      },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const { feed, playsOnPhone, orientation, tags, categories, ...details } = game;
    return {
      ...this.gameImages.wide(adminView(details)),
      feedName: feed.name,
      swipeFeedReasons: swipeFeedChecks({
        feedName: feed.name,
        playsOnPhone,
        orientation,
        howToPlay: details.howToPlay,
        tags: tags.map(({ tag }) => tag.slug),
        hasTapGenre:
          details.swipeFeedSuggested &&
          categories.some(({ category }) => category.slug === 'idle-clicker'),
      }),
    };
  }

  async hideGame(db: Prisma.TransactionClient, slug: string): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const hidden = { status: 'hidden', hiddenReason: 'manual', featured: false } as const;
    const broken = await db.game.updateMany({
      where: { id: gameId, status: 'broken' },
      data: { ...hidden, hiddenWhileBroken: true },
    });
    const active = await db.game.updateMany({
      where: { id: gameId, status: 'active' },
      data: { ...hidden, hiddenWhileBroken: false },
    });
    if (broken.count + active.count > 0) return { gameId, changed: true };
    const { hiddenReason } = await db.game.findUniqueOrThrow({
      where: { id: gameId },
      select: { hiddenReason: true },
    });
    if (hiddenReason !== 'manual') {
      throw new AppError('GAME_STATUS_LOCKED', 'A Game a Feed sync filter hides stays hidden');
    }
    return { gameId, changed: false };
  }

  async showGame(db: Prisma.TransactionClient, slug: string): Promise<GameChange> {
    const gameId = await this.gameIdOf(db, slug);
    const broken = await db.game.updateMany({
      where: {
        id: gameId,
        OR: [{ status: 'hidden', hiddenReason: 'manual', hiddenWhileBroken: true }, returnedBroken],
      },
      data: { status: 'broken', hiddenReason: null, hiddenWhileBroken: false },
    });
    if (broken.count > 0) return { gameId, changed: true };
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
    { description, howToPlay, updatedAt }: GameTextBody,
  ): Promise<GameChange> {
    const game = await db.game.findUnique({
      where: { slug },
      select: { id: true, descriptionOverride: true, howToPlayOverride: true },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    const changed =
      game.descriptionOverride !== description || game.howToPlayOverride !== howToPlay;
    if (changed) {
      const { count } = await db.game.updateMany({
        where: {
          id: game.id,
          updatedAt: { gte: updatedAt, lt: new Date(updatedAt.getTime() + 1) },
        },
        data: { descriptionOverride: description, howToPlayOverride: howToPlay },
      });
      if (count === 0) {
        throw new AppError('GAME_CHANGED', 'The Game changed after this text was opened');
      }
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

  async setSwipeFeedVerdict(
    db: Prisma.TransactionClient,
    slug: string,
    approved: boolean | null,
    reasonKey?: TurnedDownReasonKey,
  ): Promise<GameChange> {
    const game = await db.game.findUnique({
      where: { slug },
      select: { id: true, playsOnPhone: true, orientation: true },
    });
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Game not found');
    if (approved && !game.playsOnPhone) {
      throw new AppError('GAME_NOT_SWIPE_READY', 'The Game does not play on phones');
    }
    if (approved && game.orientation === 'landscape') {
      throw new AppError('GAME_NOT_SWIPE_READY', 'The Game is landscape-only');
    }
    const reason = reasonKey && storedTurnedDownReason[reasonKey];
    const { count } = await db.game.updateMany({
      where: {
        id: game.id,
        OR: [
          ...[true, false, null]
            .filter((verdict) => verdict !== approved)
            .map((verdict) => ({ swipeFeedApproved: verdict })),
          ...(reason
            ? [{ swipeFeedTurnedDownReason: null }, { swipeFeedTurnedDownReason: { not: reason } }]
            : []),
        ],
      },
      data: {
        swipeFeedApproved: approved,
        swipeFeedTurnedDownReason: approved === false ? reason : null,
      },
    });
    return { gameId: game.id, changed: count > 0 };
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
