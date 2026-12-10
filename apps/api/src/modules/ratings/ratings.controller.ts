import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Put,
  Query,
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
import { type OwnRatingDto, OwnRatingList, OwnRatingsQuery, RateGameBody } from './ratings.dto.js';
import { RatingsService } from './ratings.service.js';

const crossSite = {
  description: 'FORBIDDEN_ORIGIN for a write from another site',
  type: ErrorResponse,
};
const rateLimited = {
  description: 'RATE_LIMITED above 60 Rating writes per Account per minute',
  type: ErrorResponse,
};

@Controller()
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
@ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
export class RatingsController {
  constructor(
    private readonly ratings: RatingsService,
    private readonly sessions: SessionsService,
  ) {}

  @Put('ratings/:slug')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: "The Game carries the Account's Rating" })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown or Hidden Game',
    type: ErrorResponse,
  })
  @ApiForbiddenResponse(crossSite)
  @ApiTooManyRequestsResponse(rateLimited)
  async rate(
    @Param('slug') slug: string,
    @Body() body: RateGameBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.ratings.rate(userId, slug, body.value);
  }

  @Delete('ratings/:slug')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The Game carries no Rating from the Account' })
  @ApiForbiddenResponse(crossSite)
  @ApiTooManyRequestsResponse(rateLimited)
  async unrate(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.ratings.unrate(userId, slug);
  }

  @Get('me/ratings')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description:
      "The Account's own Ratings of the asked Games; unrated and Hidden ones are left out",
    type: OwnRatingList,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async own(
    @Query() query: OwnRatingsQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<OwnRatingDto[]> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.ratings.own(userId, query.slugs);
  }
}
