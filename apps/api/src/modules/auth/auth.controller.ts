import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiFoundResponse,
  ApiGoneResponse,
  ApiQuery,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { clientIp } from '../../common/client-ip.js';
import { Env } from '../../common/env.js';
import { AppError } from '../../common/errors.js';
import { FriendPresence } from '../friends/friend-presence.js';
import {
  ConfirmEmailLinkBody,
  DeleteMeQuery,
  type MeDto,
  MeResponse,
  RequestEmailLinkBody,
} from './auth.dto.js';
import { EmailLinkService } from './email-link.service.js';
import {
  type GoogleSignInResult,
  GoogleSignInService,
  type OAuthRequest,
} from './google-sign-in.service.js';
import {
  clearCookie,
  oauthStateCookie,
  readCookie,
  sessionCookie,
  setCookie,
} from './host-cookie.js';
import { UsersService } from '../users/users.service.js';
import { SessionsService, sessionLifetimeSeconds } from './sessions.service.js';
import { signedInAccount } from './signed-in.js';

const personal = ['Cache-Control', 'private, no-store'] as const;

@Controller()
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
@ApiForbiddenResponse({
  description: 'FORBIDDEN_ORIGIN for a write from another site',
  type: ErrorResponse,
})
export class AuthController {
  constructor(
    private readonly emailLinks: EmailLinkService,
    private readonly sessions: SessionsService,
    private readonly google: GoogleSignInService,
    private readonly users: UsersService,
    private readonly presence: FriendPresence,
    private readonly env: Env,
  ) {}

  @Post('auth/email-link')
  @HttpCode(202)
  @Header(...personal)
  @ApiAcceptedResponse({ description: 'Answered for every address, known or not' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED above 3 per address per 15 minutes or 10 per IP per hour',
    type: ErrorResponse,
  })
  @ApiServiceUnavailableResponse({ description: 'EMAIL_NOT_SENT', type: ErrorResponse })
  requestEmailLink(
    @Body() body: RequestEmailLinkBody,
    @Req() request: IncomingMessage,
  ): Promise<void> {
    return this.emailLinks.request(body, clientIp(request));
  }

  @Post('auth/email-link/confirm')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({ description: 'Signed in: sets the __Host-session cookie' })
  @ApiGoneResponse({
    description: 'LINK_EXPIRED for a used, expired or unknown link',
    type: ErrorResponse,
  })
  @ApiForbiddenResponse({
    description: 'AGE_REQUIRED when the link would create an Account without an age answer',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED above 10 per IP per 15 minutes',
    type: ErrorResponse,
  })
  async confirmEmailLink(
    @Body() body: ConfirmEmailLinkBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const token = await this.emailLinks.confirm(body, clientIp(request));
    setCookie(response, sessionCookie, token, sessionLifetimeSeconds);
  }

  @Get('auth/google')
  @ApiQuery({
    name: 'ageConfirmed',
    required: false,
    type: Boolean,
    description: "The device's answer to the age screen: true when 13 or older",
  })
  @ApiFoundResponse({
    description: 'Redirects to Google with a state kept in the __Host-oauth-state cookie',
  })
  async startGoogle(@Req() request: OAuthRequest, @Res() response: ServerResponse): Promise<void> {
    response.setHeader(...personal);
    if (this.google.available) return this.google.start(request, response);
    this.redirectAfterGoogle(response, { refused: 'unavailable' });
  }

  @Get('auth/google/callback')
  @ApiFoundResponse({
    description:
      'Redirects to /sign-in/google, setting __Host-session when signed in, or with ?error=refused, rate-limited (above 20 per IP per 15 minutes), age-required, email-unverified or unavailable',
  })
  async finishGoogle(@Req() request: OAuthRequest, @Res() response: ServerResponse): Promise<void> {
    response.setHeader(...personal);
    clearCookie(response, oauthStateCookie);
    this.redirectAfterGoogle(response, await this.google.finish(request, response));
  }

  @Post('auth/sign-out')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({ description: 'This session has ended and its cookie is cleared' })
  async signOut(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const token = readCookie(request, sessionCookie);
    if (token) await this.sessions.end(token);
    clearCookie(response, sessionCookie);
  }

  @Post('auth/sign-out-everywhere')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description: 'Every session of the Account has ended and this cookie is cleared',
  })
  @ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
  async signOutEverywhere(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    await this.sessions.endAll(userId);
    await this.users.endConnections(userId);
    await this.presence.hide(userId).catch(() => undefined);
    clearCookie(response, sessionCookie);
  }

  @Get('me')
  @Header(...personal)
  @ApiOkResponse({ description: 'The signed-in Account', type: MeResponse })
  @ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
  async me(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<MeDto> {
    const { userId, email } = await signedInAccount(this.sessions, request, response);
    return { id: userId, email };
  }

  @Delete('me')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description:
      'The Account is erased down to an empty tombstone, every session has ended and this cookie is cleared',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
  @ApiConflictResponse({
    description: 'ACCOUNT_CHANGED when accountId is not the signed-in Account; nothing is erased',
    type: ErrorResponse,
  })
  async deleteMe(
    @Query() { accountId }: DeleteMeQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await signedInAccount(this.sessions, request, response);
    if (accountId !== undefined && accountId !== userId) {
      throw new AppError('ACCOUNT_CHANGED', 'Another Account is signed in now');
    }
    await this.users.erase(userId);
    await this.sessions.endAll(userId);
    clearCookie(response, sessionCookie);
  }

  private redirectAfterGoogle(response: ServerResponse, result: GoogleSignInResult): void {
    const landing = new URL('/sign-in/google', this.env.WEB_ORIGIN);
    if ('token' in result) {
      setCookie(response, sessionCookie, result.token, sessionLifetimeSeconds);
    } else {
      landing.searchParams.set('error', result.refused);
    }
    response.writeHead(302, { location: landing.href }).end();
  }
}
