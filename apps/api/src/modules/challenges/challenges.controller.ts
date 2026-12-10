import { Body, Controller, Get, Header, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiDefaultResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { clientIp } from '../../common/client-ip.js';
import { SessionsService } from '../auth/sessions.service.js';
import { signedInAccountOrGuest } from '../auth/signed-in.js';
import { challengeLineList } from './challenge-lines.js';
import {
  type ChallengeDto,
  type ChallengeLineDto,
  ChallengeLineListResponse,
  ChallengeResponse,
  CreateChallengeBody,
  type CreatedChallengeDto,
  CreatedChallengeResponse,
} from './challenge.dto.js';
import { ChallengesService } from './challenges.service.js';

@Controller('challenges')
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class ChallengesController {
  constructor(
    private readonly challenges: ChallengesService,
    private readonly sessions: SessionsService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({
    description: 'A new Challenge link, recording the signed-in Account as its creator',
    type: CreatedChallengeResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown or Hidden Game',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED above 20 per IP per hour',
    type: ErrorResponse,
  })
  async create(
    @Body() body: CreateChallengeBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<CreatedChallengeDto> {
    const account = await signedInAccountOrGuest(this.sessions, request, response);
    return this.challenges.create(body, clientIp(request), account?.userId ?? null);
  }

  @Get('lines')
  @Header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  @ApiOkResponse({
    description: 'Every preset line, the default first',
    type: ChallengeLineListResponse,
  })
  listLines(): ChallengeLineDto[] {
    return challengeLineList;
  }

  @Get(':code')
  @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400')
  @ApiOkResponse({
    description: 'The Game and preset line of a Challenge link',
    type: ChallengeResponse,
  })
  @ApiNotFoundResponse({ description: 'CHALLENGE_NOT_FOUND', type: ErrorResponse })
  read(@Param('code') code: string): Promise<ChallengeDto> {
    return this.challenges.read(code);
  }

  @Post(':code/opens')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'The open was counted' })
  @ApiNotFoundResponse({ description: 'CHALLENGE_NOT_FOUND', type: ErrorResponse })
  countOpen(@Param('code') code: string): Promise<void> {
    return this.challenges.countOpen(code);
  }
}
