import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { SessionsService } from '../auth/sessions.service.js';
import { signedInAccount } from '../auth/signed-in.js';
import { type LibraryDto, LibraryResponse, MergeLibraryBody } from './library.dto.js';
import { LibraryService } from './library.service.js';

const crossSite = {
  description: 'FORBIDDEN_ORIGIN for a write from another site',
  type: ErrorResponse,
};
const rateLimited = {
  description: 'RATE_LIMITED above 60 Favorite and history writes per Account per minute',
  type: ErrorResponse,
};

@Controller('library')
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
@ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
export class LibraryController {
  constructor(
    private readonly library: LibraryService,
    private readonly sessions: SessionsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ description: "The signed-in Account's Library", type: LibraryResponse })
  async read(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<LibraryDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.library.read(userId);
  }

  @Put('favorites/:slug')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The Game is a Favorite' })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown or Hidden Game',
    type: ErrorResponse,
  })
  @ApiForbiddenResponse(crossSite)
  @ApiTooManyRequestsResponse(rateLimited)
  async addFavorite(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.library.addFavorite(userId, slug);
  }

  @Delete('favorites/:slug')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The Game is not a Favorite' })
  @ApiForbiddenResponse(crossSite)
  @ApiTooManyRequestsResponse(rateLimited)
  async removeFavorite(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.library.removeFavorite(userId, slug);
  }

  @Put('history/:slug')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The Game is the newest in Recently played' })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown or Hidden Game',
    type: ErrorResponse,
  })
  @ApiForbiddenResponse(crossSite)
  @ApiTooManyRequestsResponse(rateLimited)
  async played(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.library.played(userId, slug);
  }

  @Post('merge')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description:
      "The device's Recently played and Guest Ratings are merged; the answer is the Library to mirror",
    type: LibraryResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiForbiddenResponse(crossSite)
  @ApiTooManyRequestsResponse(rateLimited)
  async merge(
    @Body() body: MergeLibraryBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<LibraryDto> {
    const session = await signedInAccount(this.sessions, request, response);
    return this.library.merge(session, body.recentlyPlayed, body.ratings);
  }
}
