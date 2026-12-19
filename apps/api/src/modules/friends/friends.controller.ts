import { Controller, Delete, Get, Header, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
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
import {
  type AcceptedFriendLinkDto,
  AcceptedFriendLinkResponse,
  type CreatedFriendLinkDto,
  CreatedFriendLinkResponse,
  type FriendLinkDto,
  FriendLinkResponse,
  type FriendListDto,
  FriendListResponse,
  FriendParams,
  OpenFriendLinksResponse,
} from './friend.dto.js';
import { FriendsService } from './friends.service.js';

const notSignedIn = { description: 'NOT_SIGNED_IN', type: ErrorResponse };
const chatNameRequired = { description: 'CHAT_NAME_REQUIRED', type: ErrorResponse };
const linkNotFound = {
  description: 'FRIEND_LINK_NOT_FOUND for an unknown, used or expired link',
  type: ErrorResponse,
};
const rateLimited = (limit: string) => ({
  description: `RATE_LIMITED above ${limit} per Account`,
  type: ErrorResponse,
});
const answersLimited = rateLimited('30 accepts, declines and removals an hour');

@Controller()
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class FriendsController {
  constructor(
    private readonly friends: FriendsService,
    private readonly sessions: SessionsService,
  ) {}

  @Post('friend-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({
    description: 'A single-use Friend link that lasts 7 days',
    type: CreatedFriendLinkResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiConflictResponse(chatNameRequired)
  @ApiTooManyRequestsResponse(rateLimited('20 links a day'))
  async createLink(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<CreatedFriendLinkDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.friends.createLink(userId);
  }

  @Get('friend-links/:code')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description: 'The Friend link as the signed-in Account sees it',
    type: FriendLinkResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse(linkNotFound)
  @ApiTooManyRequestsResponse(rateLimited('60 link reads an hour'))
  async readLink(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<FriendLinkDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.friends.readLink(userId, code);
  }

  @Post('friend-links/:code/accept')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description:
      'The two Accounts are Friends and the link is used up; when they already were, the link is kept',
    type: AcceptedFriendLinkResponse,
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED for your own link',
    type: ErrorResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse(linkNotFound)
  @ApiConflictResponse({
    description: 'CHAT_NAME_REQUIRED, or FRIEND_LIMIT_REACHED when either Account has 200 Friends',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse(answersLimited)
  async accept(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AcceptedFriendLinkDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.friends.accept(userId, code);
  }

  @Post('friend-links/:code/decline')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description: 'The link is deleted; the sender is not told',
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED for your own link',
    type: ErrorResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiNotFoundResponse(linkNotFound)
  @ApiTooManyRequestsResponse(answersLimited)
  async decline(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.friends.decline(userId, code);
  }

  @Get('me/friend-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description: "The signed-in Account's open Friend links, newest first",
    type: OpenFriendLinksResponse,
  })
  @ApiUnauthorizedResponse(notSignedIn)
  async openLinks(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<CreatedFriendLinkDto[]> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.friends.openLinks(userId);
  }

  @Delete('me/friend-links/:code')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description: "The link stops working; another Account's or an unknown code changes nothing",
  })
  @ApiUnauthorizedResponse(notSignedIn)
  async cancelLink(
    @Param('code') code: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.friends.cancelLink(userId, code);
  }

  @Get('me/friends')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ description: "The signed-in Account's Friends", type: FriendListResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  async list(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<FriendListDto> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    return this.friends.list(userId);
  }

  @Delete('me/friends/:friendId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({ description: 'The two Accounts are no longer Friends, on both lists' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse(notSignedIn)
  @ApiTooManyRequestsResponse(answersLimited)
  async remove(
    @Param() { friendId }: FriendParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.friends.remove(userId, friendId);
  }
}
