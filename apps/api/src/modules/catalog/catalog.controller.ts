import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiDefaultResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { ErrorResponse } from '../../common/api-schemas.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import type { Page } from '../../common/page.js';
import { CatalogService } from './catalog.service.js';
import { RankingsService } from './rankings.service.js';
import { SwipeFeedService } from './swipe-feed.service.js';
import { type CatalogSummaryDto, CatalogSummaryResponse } from './catalog-summary.dto.js';
import { CategoryList, type CategorySummaryDto } from './category.dto.js';
import { ListTagsQuery, type TagDto, TagList, TagResponse } from './tag.dto.js';
import {
  type GameDetailDto,
  type GameDto,
  GameList,
  GameResponse,
  type GamesLikeDto,
  type GamesLikePageDto,
  GamesLikePageList,
  GamesLikeResponse,
  ListGamesQuery,
  RandomGameResponse,
  type RankedGameDto,
  RankedGameList,
  RankedGamesQuery,
  SearchGamesQuery,
  type SimilarGameDto,
  SimilarGameList,
  SimilarGamesQuery,
  type SwipeGameDto,
  SwipeGameList,
} from './game.dto.js';

const catalogCacheControl = 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400';

@Controller()
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly rankings: RankingsService,
    private readonly swipeFeed: SwipeFeedService,
    private readonly env: Env,
  ) {}

  @Get('games')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({ description: 'Active Games, newest first', type: GameList })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  listGames(@Query() query: ListGamesQuery): Promise<Page<GameDto>> {
    return this.catalog.listGames(query);
  }

  @Get('todays-pick')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description:
      'One Game for everyone today: a daily rotation of the Featured Games, else the newest',
    type: GameResponse,
  })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND when the Catalog is empty',
    type: ErrorResponse,
  })
  getTodaysPick(): Promise<GameDetailDto> {
    return this.catalog.getTodaysPick();
  }

  @Get('popular-games')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description:
      'Popular this week: active Games with the most minutes played over the last 7 days; empty until 6 Games qualify',
    type: RankedGameList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  listPopularGames(@Query() { limit }: RankedGamesQuery): Promise<Page<RankedGameDto>> {
    return this.rankings.listPopular(limit);
  }

  @Get('trending-games')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description:
      'Trending: active Games with the biggest rise in plays over the last 2 days; empty until 6 Games qualify',
    type: RankedGameList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  listTrendingGames(@Query() { limit }: RankedGamesQuery): Promise<Page<RankedGameDto>> {
    return this.rankings.listTrending(limit);
  }

  @Get('swipe-feed')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description:
      'The Swipe feed: up to 20 approved, active Games that play on phones and are not landscape-only, by minutes played over the last 7 days, then newest; with more than 20, the 10 most played and 10 of the others that change every UTC day',
    type: SwipeGameList,
  })
  @ApiNotFoundResponse({ description: 'NOT_FOUND while SWIPE_FEED is off', type: ErrorResponse })
  listSwipeFeed(): Promise<Page<SwipeGameDto>> {
    if (this.env.SWIPE_FEED === 'off') throw new AppError('NOT_FOUND', 'Not found');
    return this.swipeFeed.list();
  }

  @Get('random-game')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'One active Game, picked anew on every call',
    type: RandomGameResponse,
  })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND when the Catalog is empty',
    type: ErrorResponse,
  })
  getRandomGame(): Promise<GameDto> {
    return this.catalog.getRandomGame();
  }

  @Get('games/:slug')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({ description: 'One active Game', type: GameResponse })
  @ApiNotFoundResponse({ description: 'GAME_NOT_FOUND', type: ErrorResponse })
  getGame(@Param('slug') slug: string): Promise<GameDetailDto> {
    return this.catalog.getGame(slug);
  }

  @Get('games/:slug/similar')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description: 'Active Games ranked by shared Categories and Tags',
    type: SimilarGameList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiNotFoundResponse({ description: 'GAME_NOT_FOUND', type: ErrorResponse })
  listSimilarGames(
    @Param('slug') slug: string,
    @Query() query: SimilarGamesQuery,
  ): Promise<Page<SimilarGameDto>> {
    return this.catalog.listSimilarGames(slug, query);
  }

  @Get('games/:slug/games-like')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description:
      'The close matches of an active Game for its "games like" page, closest first, with what each shares',
    type: GamesLikeResponse,
  })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown, Hidden or broken Game, or one with no close match',
    type: ErrorResponse,
  })
  getGamesLike(@Param('slug') slug: string): Promise<GamesLikeDto> {
    return this.catalog.getGamesLike(slug);
  }

  @Get('games-like')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description: 'Games whose "games like" page is indexable, by slug, for the sitemap',
    type: GamesLikePageList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  listGamesLikePages(@Query() query: ListTagsQuery): Promise<Page<GamesLikePageDto>> {
    return this.catalog.listGamesLikePages(query);
  }

  @Get('categories')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description: 'Every Category, sorted by name, with its active Game count and cover',
    type: CategoryList,
  })
  listCategories(): Promise<Page<CategorySummaryDto>> {
    return this.catalog.listCategories();
  }

  @Get('search')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description: 'Active Games matching the words, best title matches first',
    type: GameList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  searchGames(@Query() query: SearchGamesQuery): Promise<Page<GameDto>> {
    return this.catalog.searchGames(query);
  }

  @Get('tags')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({
    description: 'Every Tag, sorted by slug, with its active Game count (0 when it has none)',
    type: TagList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  listTags(@Query() query: ListTagsQuery): Promise<Page<TagDto>> {
    return this.catalog.listTags(query);
  }

  @Get('tags/:slug')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({ description: 'One Tag with its active Game count', type: TagResponse })
  @ApiNotFoundResponse({ description: 'TAG_NOT_FOUND', type: ErrorResponse })
  getTag(@Param('slug') slug: string): Promise<TagDto> {
    return this.catalog.getTag(slug);
  }

  @Get('catalog')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({ description: 'Counts across the Catalog', type: CatalogSummaryResponse })
  summariseCatalog(): Promise<CatalogSummaryDto> {
    return this.catalog.summarise();
  }
}
