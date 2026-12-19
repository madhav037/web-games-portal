import { Body, Controller, Get, Header, HttpCode, Post, Req } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { IncomingMessage } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { clientIp } from '../../common/client-ip.js';
import { chatReportReasonList } from './chat-report-reasons.js';
import { reportReasonList } from './report-reasons.js';
import {
  type ChatReportReasonDto,
  ChatReportReasonListResponse,
  CreateReportBody,
  type ReportReasonDto,
  ReportReasonListResponse,
} from './report.dto.js';
import { ReportsService } from './reports.service.js';

const cacheableReasons = [
  'Cache-Control',
  'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
] as const;

@Controller('reports')
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @ApiAcceptedResponse({ description: 'The report was stored' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiForbiddenResponse({
    description: 'FORBIDDEN_ORIGIN for a cross-site write',
    type: ErrorResponse,
  })
  @ApiNotFoundResponse({
    description: 'GAME_NOT_FOUND for an unknown, Hidden or broken Game',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED above 10 per IP per hour',
    type: ErrorResponse,
  })
  create(@Body() body: CreateReportBody, @Req() request: IncomingMessage): Promise<void> {
    return this.reports.create(body, clientIp(request));
  }

  @Get('reasons')
  @Header(...cacheableReasons)
  @ApiOkResponse({ description: 'Every report reason', type: ReportReasonListResponse })
  listReasons(): ReportReasonDto[] {
    return reportReasonList;
  }

  @Get('chat-reasons')
  @Header(...cacheableReasons)
  @ApiOkResponse({
    description: 'Every reason for reporting a message or member in a friend room',
    type: ChatReportReasonListResponse,
  })
  listChatReasons(): ChatReportReasonDto[] {
    return chatReportReasonList;
  }
}
