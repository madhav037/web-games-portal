import { Controller, Delete, Get, Header, HttpCode, Param, Put, Req, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiDefaultResponse,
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
import { type BlockedPlayer, blockLimit, UserBlocks } from '../users/user-blocks.service.js';
import { BlockedPlayerList, BlockParams } from './room.dto.js';
import { VoicePeers } from './voice-peers.js';

const notSignedIn = { description: 'NOT_SIGNED_IN', type: ErrorResponse };

@Controller('me/blocks')
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class BlocksController {
  constructor(
    private readonly blocks: UserBlocks,
    private readonly sessions: SessionsService,
    private readonly voicePeers: VoicePeers,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description: 'The players the signed-in Account blocked',
    type: BlockedPlayerList,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  async list(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<BlockedPlayer[]> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.blocks.list(userId);
  }

  @Put(':memberId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description:
      "Neither Account sees the other's messages or connects to the other in Voice in any room, a friendship between them ends as if removed, and Room invites between them are dropped; the blocked Account is not told. Blocking again changes nothing",
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED, also for blocking yourself',
    type: ErrorResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse({
    description:
      'REPORT_TARGET_NOT_FOUND for an Account that is not a Friend and was never in a room with you',
    type: ErrorResponse,
  })
  @ApiConflictResponse({
    description: `BLOCK_LIMIT_REACHED at ${blockLimit} blocks`,
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED: 30 blocks an hour',
    type: ErrorResponse,
  })
  async block(
    @Param() { memberId }: BlockParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    if (await this.blocks.block(userId, memberId)) {
      await this.voicePeers.pairChanged(userId, memberId);
    }
  }

  @Delete(':memberId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'Unblocked; unblocking again changes nothing' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  async unblock(
    @Param() { memberId }: BlockParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    if (await this.blocks.unblock(userId, memberId)) {
      await this.voicePeers.pairChanged(userId, memberId);
    }
  }
}
