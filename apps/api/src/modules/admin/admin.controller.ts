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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import type { Page } from '../../common/page.js';
import type { WithMeta } from '../../common/with-meta.js';
import {
  type AdminGameDetailDto,
  type AdminGameDto,
  AdminGameList,
  AdminGameResponse,
  GameTextBody,
  ListAdminGamesQuery,
  TurnDownSwipeFeedQuery,
} from '../catalog/admin-game.dto.js';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  type AdminAnalyticsDailyDto,
  AdminAnalyticsDailyResponse,
  type AdminAnalyticsGamesDto,
  AdminAnalyticsGamesResponse,
  type AdminAnalyticsMeta,
  type AdminAnalyticsWaitingDto,
  AdminAnalyticsWaitingResponse,
  AnalyticsRangeQuery,
} from './admin-analytics.dto.js';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import { AdminAccess, AdminGuard } from './admin-access.service.js';
import { AdminGamesService } from './admin-games.service.js';
import {
  type AdminAccountChatReportsDto,
  AdminAccountChatReportsResponse,
  AdminChatReportQueue,
  AdminMemberParams,
  AdminMessageParams,
  AdminReportQueue,
  type AdminReportedAccountDto,
  type AdminReportedGameDto,
  ChatAccessBody,
  ListAdminReportsQuery,
  type ResolvedReportsDto,
  ResolvedReportsResponse,
} from './admin-reports.dto.js';
import { AdminReportsService } from './admin-reports.service.js';
import {
  type AdminMeDto,
  AdminMeResponse,
  SecondFactorCodeBody,
  type SecondFactorSetupDto,
  SecondFactorSetupResponse,
} from './admin.dto.js';
import { SecondFactorService } from './second-factor.service.js';

const personal = ['Cache-Control', 'private, no-store'] as const;
const codeErrors = {
  description: 'SECOND_FACTOR_INVALID for a wrong or already used code, VALIDATION_FAILED',
  type: ErrorResponse,
};
const tooManyCodes = {
  description: 'RATE_LIMITED after 5 codes per Account in 15 minutes',
  type: ErrorResponse,
};

@Controller('admin')
@UseGuards(AdminGuard)
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
@ApiUnauthorizedResponse({ description: 'NOT_SIGNED_IN', type: ErrorResponse })
@ApiNotFoundResponse({
  description: 'NOT_FOUND for an Account that is not an admin',
  type: ErrorResponse,
})
@ApiForbiddenResponse({
  description:
    'SECOND_FACTOR_SETUP_REQUIRED, SECOND_FACTOR_REQUIRED, or FORBIDDEN_ORIGIN for a write from another site',
  type: ErrorResponse,
})
@ApiServiceUnavailableResponse({
  description: 'ADMIN_NOT_CONFIGURED when the server has no ADMIN_TOTP_KEY',
  type: ErrorResponse,
})
export class AdminController {
  constructor(
    private readonly access: AdminAccess,
    private readonly secondFactor: SecondFactorService,
    private readonly games: AdminGamesService,
    private readonly catalog: CatalogService,
    private readonly reports: AdminReportsService,
    private readonly analytics: AdminAnalyticsService,
  ) {}

  @Get('me')
  @Header(...personal)
  @ApiOkResponse({ description: "The admin's two-factor state", type: AdminMeResponse })
  async me(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminMeDto> {
    const { secondFactor } = await this.access.admit(request, response, 'any');
    return { secondFactor };
  }

  @Post('second-factor/setup')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'A new pending key; calling again replaces it until a code enables it',
    type: SecondFactorSetupResponse,
  })
  async setUp(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<SecondFactorSetupDto> {
    const { userId } = await this.access.admit(request, response, 'set-up');
    return this.secondFactor.setUp(userId);
  }

  @Post('second-factor/enable')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'Two-factor is on and this session is verified',
    type: AdminMeResponse,
  })
  @ApiBadRequestResponse(codeErrors)
  @ApiTooManyRequestsResponse(tooManyCodes)
  async enable(
    @Body() { code }: SecondFactorCodeBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminMeDto> {
    const { userId, sessionToken } = await this.access.admit(request, response, 'set-up');
    await this.secondFactor.enable(userId, sessionToken, code);
    return { secondFactor: 'verified' };
  }

  @Post('second-factor/verify')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({ description: 'This session is verified for 12 hours', type: AdminMeResponse })
  @ApiBadRequestResponse(codeErrors)
  @ApiTooManyRequestsResponse(tooManyCodes)
  async verify(
    @Body() { code }: SecondFactorCodeBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminMeDto> {
    const { userId, sessionToken } = await this.access.admit(request, response, 'verify');
    await this.secondFactor.verify(userId, sessionToken, code);
    return { secondFactor: 'verified' };
  }

  @Get('games')
  @Header(...personal)
  @ApiOkResponse({ description: 'Every Game in the Catalog, newest first', type: AdminGameList })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async listGames(
    @Query() query: ListAdminGamesQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<Page<AdminGameDto>> {
    await this.access.admit(request, response, 'panel');
    return this.catalog.listAllGames(query);
  }

  @Get('games/:slug')
  @Header(...personal)
  @ApiOkResponse({ description: 'One Game, whatever its status', type: AdminGameResponse })
  async game(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    await this.access.admit(request, response, 'panel');
    return this.games.game(slug);
  }

  @Post('games/:slug/hide')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'The Game is Hidden by an admin and not Featured',
    type: AdminGameResponse,
  })
  @ApiConflictResponse({
    description: 'GAME_STATUS_LOCKED for a Game hidden by a Feed sync filter',
    type: ErrorResponse,
  })
  async hide(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.hide(userId, slug);
  }

  @Post('games/:slug/show')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description:
      'The Game is active again; one that was broken stays broken while its Feed gets a health check, which brings it back when its page loads',
    type: AdminGameResponse,
  })
  @ApiConflictResponse({
    description: 'GAME_STATUS_LOCKED for a Game hidden by a Feed sync filter, or broken',
    type: ErrorResponse,
  })
  async show(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.show(userId, slug);
  }

  @Post('games/:slug/feature')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: "The Game is in the home page's featured row",
    type: AdminGameResponse,
  })
  @ApiConflictResponse({
    description: 'GAME_STATUS_LOCKED for a Game that is not active',
    type: ErrorResponse,
  })
  async feature(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.feature(userId, slug);
  }

  @Post('games/:slug/unfeature')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({ description: 'The Game is not Featured', type: AdminGameResponse })
  async unfeature(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.unfeature(userId, slug);
  }

  @Get('reports')
  @Header(...personal)
  @ApiOkResponse({
    description: 'Games with open reports, the newest open report first',
    type: AdminReportQueue,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async listReports(
    @Query() query: ListAdminReportsQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<Page<AdminReportedGameDto>> {
    await this.access.admit(request, response, 'panel');
    return this.reports.queue(query);
  }

  @Get('chat-reports')
  @Header(...personal)
  @ApiOkResponse({
    description: 'Accounts with open chat reports, the newest open report first',
    type: AdminChatReportQueue,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async listChatReports(
    @Query() query: ListAdminReportsQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<Page<AdminReportedAccountDto>> {
    await this.access.admit(request, response, 'panel');
    return this.reports.chatQueue(query);
  }

  @Get('chat-reports/:memberId')
  @Header(...personal)
  @ApiOkResponse({
    description: "An Account's open chat reports with their evidence, newest first",
    type: AdminAccountChatReportsResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async chatReportsAbout(
    @Param() { memberId }: AdminMemberParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminAccountChatReportsDto> {
    await this.access.admit(request, response, 'panel');
    return this.reports.chatReportsAbout(memberId);
  }

  @Post('chat-reports/:memberId/dismiss')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description: 'Every open report about the Account is dismissed; none open changes nothing',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async dismissChatReports(
    @Param() { memberId }: AdminMemberParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await this.access.admit(request, response, 'panel');
    await this.reports.dismissChatReports(userId, memberId);
  }

  @Post('chat-reports/:memberId/strike')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description:
      'Every open report about the Account is upheld, its reported messages hidden, and one strike given on the ladder (1: chat paused 24 h, 2 in 180 days: 7 days, 3 or more: removed); none open changes nothing',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async strike(
    @Param() { memberId }: AdminMemberParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await this.access.admit(request, response, 'panel');
    await this.reports.strike(userId, memberId);
  }

  @Post('chat-messages/:messageId/hide')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description: 'The message is hidden for everyone in its room; hidden already changes nothing',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async hideChatMessage(
    @Param() { messageId }: AdminMessageParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await this.access.admit(request, response, 'panel');
    await this.reports.hideMessage(userId, messageId);
  }

  @Post('accounts/:memberId/chat-access')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description:
      'remove: chat access removed now, with no strike; restore: pause and removal cleared, strikes kept. Already so changes nothing',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async setChatAccess(
    @Param() { memberId }: AdminMemberParams,
    @Body() { action }: ChatAccessBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await this.access.admit(request, response, 'panel');
    await this.reports.setChatAccess(userId, memberId, action);
  }

  @Delete('accounts/:memberId/chat-name')
  @HttpCode(204)
  @Header(...personal)
  @ApiNoContentResponse({
    description:
      'The chat name is cleared; the Account picks a new one on its next join. No chat name changes nothing',
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async clearChatName(
    @Param() { memberId }: AdminMemberParams,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { userId } = await this.access.admit(request, response, 'panel');
    await this.reports.clearChatName(userId, memberId);
  }

  @Post('games/:slug/reports/resolve')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'Every open report of the Game is resolved; none open changes nothing',
    type: ResolvedReportsResponse,
  })
  async resolveReports(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<ResolvedReportsDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.reports.resolve(userId, slug);
  }

  @Put('games/:slug/text')
  @Header(...personal)
  @ApiOkResponse({
    description: "Our text is saved; null or empty text goes back to the Feed's",
    type: AdminGameResponse,
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED for text over 2,000 characters',
    type: ErrorResponse,
  })
  @ApiConflictResponse({
    description: 'GAME_CHANGED when the Game was saved after `updatedAt`; the text is not saved',
    type: ErrorResponse,
  })
  async setText(
    @Param('slug') slug: string,
    @Body() text: GameTextBody,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.setText(userId, slug, text);
  }

  @Post('games/:slug/same-screen')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'The Game is a Same-screen 2-player Game whatever the Feed sync hand list says',
    type: AdminGameResponse,
  })
  async markSameScreen(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.setSameScreen(userId, slug, true);
  }

  @Delete('games/:slug/same-screen')
  @Header(...personal)
  @ApiOkResponse({
    description:
      'The Game is not a Same-screen 2-player Game whatever the Feed sync hand list says',
    type: AdminGameResponse,
  })
  async unmarkSameScreen(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.setSameScreen(userId, slug, false);
  }

  @Post('games/:slug/swipe-feed')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'The Game is approved for the Swipe feed',
    type: AdminGameResponse,
  })
  @ApiConflictResponse({
    description:
      'GAME_NOT_SWIPE_READY for a Game that does not play on phones or is landscape-only',
    type: ErrorResponse,
  })
  async approveSwipeFeed(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.approveSwipeFeed(userId, slug);
  }

  @Delete('games/:slug/swipe-feed')
  @Header(...personal)
  @ApiOkResponse({
    description: 'The Game is turned down for the Swipe feed',
    type: AdminGameResponse,
  })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED for an unknown reason',
    type: ErrorResponse,
  })
  async turnDownSwipeFeed(
    @Param('slug') slug: string,
    @Query() { reason }: TurnDownSwipeFeedQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.turnDownSwipeFeed(userId, slug, reason);
  }

  @Post('games/:slug/swipe-feed/reset')
  @HttpCode(200)
  @Header(...personal)
  @ApiOkResponse({
    description: 'The Game is not reviewed for the Swipe feed: no verdict and no reason',
    type: AdminGameResponse,
  })
  async resetSwipeFeed(
    @Param('slug') slug: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminGameDetailDto> {
    const { userId } = await this.access.admit(request, response, 'panel');
    return this.games.resetSwipeFeed(userId, slug);
  }

  @Get('analytics/daily')
  @Header(...personal)
  @ApiOkResponse({
    description:
      'The site numbers per UTC day for the last 7, 30 or 90 days including today, oldest first',
    type: AdminAnalyticsDailyResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async analyticsDaily(
    @Query() { days }: AnalyticsRangeQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<WithMeta<AdminAnalyticsDailyDto, AdminAnalyticsMeta>> {
    await this.access.admit(request, response, 'panel');
    return this.analytics.daily(days);
  }

  @Get('analytics/waiting')
  @Header(...personal)
  @ApiOkResponse({
    description: 'Open Game reports and chat reports, with when the oldest of each was made',
    type: AdminAnalyticsWaitingResponse,
  })
  async analyticsWaiting(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<AdminAnalyticsWaitingDto> {
    await this.access.admit(request, response, 'panel');
    return this.analytics.waiting();
  }

  @Get('analytics/games')
  @Header(...personal)
  @ApiOkResponse({
    description:
      'The top Games and the Few-minutes Games of the last 7, 30 or 90 days, kept for 5 minutes',
    type: AdminAnalyticsGamesResponse,
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  async analyticsGames(
    @Query() { days }: AnalyticsRangeQuery,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<WithMeta<AdminAnalyticsGamesDto, { nextCursor: null }>> {
    await this.access.admit(request, response, 'panel');
    return this.analytics.games(days);
  }
}
