import {
  Body,
  Controller,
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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { SessionsService } from '../auth/sessions.service.js';
import { signedInAccount } from '../auth/signed-in.js';
import { UsersService } from '../users/users.service.js';
import {
  CreateRoomBody,
  type CreatedRoomDto,
  CreatedRoomResponse,
  type RoomDto,
  RoomResponse,
  type RoomStatusDto,
  RoomStatusResponse,
  SetChatNameBody,
} from './room.dto.js';
import { RoomsService } from './rooms.service.js';

const notSignedIn = { description: 'NOT_SIGNED_IN', type: ErrorResponse };
const roomNotFound = { description: 'ROOM_NOT_FOUND', type: ErrorResponse };

@Controller()
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
  ) {}

  @Post('rooms')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({
    description: 'A new friend room for this Game, owned by the signed-in Account',
    type: CreatedRoomResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown or Hidden Game',
    type: ErrorResponse,
  })
  async create(
    @Body() body: CreateRoomBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<CreatedRoomDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.create(userId, body.gameSlug);
  }

  @Get('rooms/:code')
  @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400')
  @ApiOkResponse({ description: "The room's Game, the same for everyone", type: RoomResponse })
  @ApiNotFoundResponse(roomNotFound)
  read(@Param('code') code: string): Promise<RoomDto> {
    return this.rooms.read(code);
  }

  @Get('rooms/:code/me')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description: 'The room as the signed-in Account sees it',
    type: RoomStatusResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse(roomNotFound)
  async status(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<RoomStatusDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.status(userId, code);
  }

  @Post('rooms/:code/members')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description: 'The signed-in Account is in the room; joining again changes nothing',
    type: RoomStatusResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse(roomNotFound)
  @ApiConflictResponse({ description: 'CHAT_NAME_REQUIRED or ROOM_FULL', type: ErrorResponse })
  @ApiForbiddenResponse({ description: 'REMOVED_FROM_ROOM', type: ErrorResponse })
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  async join(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<RoomStatusDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.join(userId, code);
  }

  @Put('me/chat-name')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The chat name friends in rooms see' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  async setChatName(
    @Body() body: SetChatNameBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.users.setChatName(userId, body.chatName);
  }
}
