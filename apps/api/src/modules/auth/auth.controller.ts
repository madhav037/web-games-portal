import { Body, Controller, Get, Header, HttpCode, Post, Req, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { clientIp } from '../../common/client-ip.js';
import { AppError } from '../../common/errors.js';
import { ConfirmEmailLinkBody, type MeDto, MeResponse, RequestEmailLinkBody } from './auth.dto.js';
import { EmailLinkService } from './email-link.service.js';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from './session-cookie.js';
import { SessionsService, sessionLifetimeSeconds } from './sessions.service.js';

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
    setSessionCookie(response, token, sessionLifetimeSeconds);
  }

  @Post('auth/sign-out')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({ description: 'This session has ended and its cookie is cleared' })
  async signOut(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const token = readSessionCookie(request);
    if (token) await this.sessions.end(token);
    clearSessionCookie(response);
  }

  @Get('me')
  @Header(...personal)
  @ApiOkResponse({ description: 'The signed-in Account', type: MeResponse })
  @ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
  async me(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<MeDto> {
    const token = readSessionCookie(request);
    const session = token ? await this.sessions.resolve(token) : null;
    if (!token || !session) throw new AppError('NOT_SIGNED_IN', 'Not signed in');
    if (session.extended) setSessionCookie(response, token, sessionLifetimeSeconds);
    return { email: session.email };
  }
}
