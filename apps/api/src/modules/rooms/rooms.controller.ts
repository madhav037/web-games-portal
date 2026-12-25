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
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import type { Page } from '../../common/page.js';
import { SessionsService } from '../auth/sessions.service.js';
import { signedInAccount } from '../auth/signed-in.js';
import {
  type ChatMessageDto,
  ChatMessagePage,
  CreateChatReportBody,
  ChatMessageResponse,
  CreateRoomBody,
  type CreatedRoomDto,
  InviteFriendBody,
  CreatedRoomResponse,
  ListChatMessagesQuery,
  type RealtimeTicketDto,
  RealtimeTicketResponse,
  type RoomDto,
  RoomMemberParams,
  type RoomInviteDto,
  RoomInviteList,
  RoomResponse,
  type RoomStatusDto,
  RoomStatusResponse,
  SendChatMessageBody,
  SetChatNameBody,
  VoiceCallQuery,
  type VoiceSeatDto,
  VoiceSeatResponse,
} from './room.dto.js';
import { RoomsService } from './rooms.service.js';

const notSignedIn = { description: 'NOT_SIGNED_IN', type: ErrorResponse };
const roomNotFound = { description: 'ROOM_NOT_FOUND', type: ErrorResponse };
const rateLimited = (limit: string) => ({
  description: `RATE_LIMITED: ${limit}`,
  type: ErrorResponse,
});
const voiceOff = {
  description: 'ROOM_NOT_FOUND, or VOICE_OFF while ROOM_VOICE is off',
  type: ErrorResponse,
};
const notMember = {
  description: 'NOT_ROOM_MEMBER, or REMOVED_FROM_ROOM for a removed member',
  type: ErrorResponse,
};
const suspendedText =
  'CHAT_SUSPENDED while chat is paused or removed for the Account; `details` holds `until` with the end of a pause';
const suspended = { description: suspendedText, type: ErrorResponse };
const notMemberOrSuspended = {
  description: `${notMember.description}, or ${suspendedText}`,
  type: ErrorResponse,
};

@Controller()
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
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
  @ApiForbiddenResponse(suspended)
  @ApiTooManyRequestsResponse(rateLimited('10 rooms an hour'))
  async create(
    @Body() body: CreateRoomBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<CreatedRoomDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.create(userId, body.gameSlug);
  }

  @Get('rooms/:code')
  @Header('Cache-Control', 'public, max-age=10, s-maxage=30')
  @ApiOkResponse({
    description: "The room's Game and whether the room is still open, the same for everyone",
    type: RoomResponse,
  })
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
  @ApiForbiddenResponse({
    description: `REMOVED_FROM_ROOM, or ${suspendedText}`,
    type: ErrorResponse,
  })
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  @ApiTooManyRequestsResponse(rateLimited('30 joins an hour'))
  async join(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<RoomStatusDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.join(userId, code);
  }

  @Delete('rooms/:code/members/me')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description:
      'The signed-in Account left; an owner hands the room to the earliest-joined member, and the last one out closes it',
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMember)
  @ApiNotFoundResponse(roomNotFound)
  async leave(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.leave(userId, code);
  }

  @Delete('rooms/:code/members/:memberId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description: 'The owner removed the member, who cannot rejoin through this link',
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED, also for the owner removing themselves',
    type: ErrorResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse({
    description: 'NOT_ROOM_OWNER, or NOT_ROOM_MEMBER when that member is not in the room',
    type: ErrorResponse,
  })
  @ApiNotFoundResponse(roomNotFound)
  async remove(
    @Param() { code, memberId }: RoomMemberParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.remove(userId, code, memberId);
  }

  @Get('rooms/:code/messages')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ description: "The room's messages, newest first", type: ChatMessagePage })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMember)
  @ApiNotFoundResponse(roomNotFound)
  async messages(
    @Param('code') code: string,
    @Query() query: ListChatMessagesQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<Page<ChatMessageDto>> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.messages(userId, code, query);
  }

  @Post('rooms/:code/messages')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({
    description: 'The stored message, also delivered live to the room',
    type: ChatMessageResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMemberOrSuspended)
  @ApiNotFoundResponse(roomNotFound)
  @ApiConflictResponse({ description: 'CHAT_NAME_REQUIRED', type: ErrorResponse })
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  @ApiUnprocessableEntityResponse({
    description:
      'MESSAGE_BLOCKED: a link, contact details or an image; `details[0].message` is `link`, `contact` or `image`',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse(rateLimited('5 messages in 10 seconds'))
  async send(
    @Param('code') code: string,
    @Body() body: SendChatMessageBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<ChatMessageDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.send(userId, code, body.body);
  }

  @Post('rooms/:code/ticket')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({
    description: 'A one-use ticket to open the realtime socket for this room',
    type: RealtimeTicketResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMemberOrSuspended)
  @ApiNotFoundResponse(roomNotFound)
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  async ticket(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<RealtimeTicketDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.ticket(userId, code);
  }

  @Post('rooms/:code/invites')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description:
      'Invites a Friend for 10 minutes; answers the same and delivers nothing to a non-Friend, a removed or current Member, a Friend without Chat access, or the same Friend again within 10 minutes',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMemberOrSuspended)
  @ApiNotFoundResponse(roomNotFound)
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  @ApiTooManyRequestsResponse(rateLimited('30 invites an hour'))
  async invite(
    @Param('code') code: string,
    @Body() { friendId }: InviteFriendBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.invite(userId, code, friendId);
  }

  @Get('me/room-invites')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ description: "The signed-in Account's open Room invites", type: RoomInviteList })
  @ApiUnauthorizedResponse(notSignedIn)
  async invites(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<RoomInviteDto[]> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.invites(userId);
  }

  @Delete('me/room-invites/:code')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The Room invite is gone; an unknown one changes nothing' })
  @ApiUnauthorizedResponse(notSignedIn)
  async dismissInvite(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.dismissInvite(userId, code);
  }

  @Post('rooms/:code/voice')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description:
      'A 45-second seat in Voice, the ICE servers and the seated Members to connect to; taking it again renews it, and taking it with another call ID ends the Account’s earlier call, in any room',
    type: VoiceSeatResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMemberOrSuspended)
  @ApiNotFoundResponse(voiceOff)
  @ApiConflictResponse({
    description: 'VOICE_FULL: 4 Members are in Voice already',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse(rateLimited('20 seat joins an hour'))
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  async joinVoice(
    @Param('code') code: string,
    @Query() { callId }: VoiceCallQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<VoiceSeatDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.rooms.joinVoice(userId, code, callId);
  }

  @Put('rooms/:code/voice')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The seat lasts another 45 seconds' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse(notMember)
  @ApiNotFoundResponse(voiceOff)
  @ApiConflictResponse({
    description:
      'VOICE_SEAT_GONE: the seat expired or was never taken; take a new one. VOICE_MOVED: a newer call of this Account holds the seat',
    type: ErrorResponse,
  })
  @ApiGoneResponse({ description: 'ROOM_CLOSED', type: ErrorResponse })
  async renewVoice(
    @Param('code') code: string,
    @Query() { callId }: VoiceCallQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.renewVoice(userId, code, callId);
  }

  @Delete('rooms/:code/voice')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description:
      'This call is out of Voice; leaving again, or after a newer call took the seat, changes nothing',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse(voiceOff)
  async leaveVoice(
    @Param('code') code: string,
    @Query() { callId }: VoiceCallQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.leaveVoice(userId, code, callId);
  }

  @Post('rooms/:code/reports')
  @HttpCode(202)
  @Header('Cache-Control', 'private, no-store')
  @ApiAcceptedResponse({
    description:
      'The report is stored with a copy of the messages before it; a repeat of an open report changes nothing',
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED, also for reporting yourself',
    type: ErrorResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiForbiddenResponse({
    description: 'NOT_ROOM_MEMBER for an Account that never joined the room',
    type: ErrorResponse,
  })
  @ApiNotFoundResponse({
    description:
      'ROOM_NOT_FOUND, or REPORT_TARGET_NOT_FOUND for a member or message not of this room',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse(rateLimited('10 reports an hour'))
  async report(
    @Param('code') code: string,
    @Body() body: CreateChatReportBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.report(userId, code, body);
  }

  @Put('me/chat-name')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The chat name friends in rooms see' })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED, also for a swear word or contact details',
    type: ErrorResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  async setChatName(
    @Body() body: SetChatNameBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.rooms.setChatName(userId, body.chatName);
  }
}
