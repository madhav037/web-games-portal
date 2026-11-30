import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiDefaultResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { ErrorResponse } from '../../common/api-schemas.js';
import type { Page } from '../../common/page.js';
import { CatalogService } from './catalog.service.js';
import { type GameDto, GameList, GameResponse, ListGamesQuery } from './game.dto.js';

const catalogCacheControl = 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400';

@Controller('games')
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({ description: 'Active Games, newest first', type: GameList })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  listGames(@Query() query: ListGamesQuery): Promise<Page<GameDto>> {
    return this.catalog.listGames(query);
  }

  @Get(':slug')
  @Header('Cache-Control', catalogCacheControl)
  @ApiOkResponse({ description: 'One active Game', type: GameResponse })
  @ApiNotFoundResponse({ description: 'GAME_NOT_FOUND', type: ErrorResponse })
  getGame(@Param('slug') slug: string): Promise<GameDto> {
    return this.catalog.getGame(slug);
  }
}
