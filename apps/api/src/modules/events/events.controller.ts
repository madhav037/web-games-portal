import { Body, Controller, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiDefaultResponse,
  ApiForbiddenResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { IncomingMessage } from 'node:http';
import { ErrorResponse } from '../../common/api-schemas.js';
import { clientIp } from '../../common/client-ip.js';
import { SameSiteWriteGuard } from '../../common/same-site-write.guard.js';
import { EventsService } from './events.service.js';
import { PlayEventBatchBody } from './play-event.dto.js';

@Controller('events')
@ApiDefaultResponse({ description: 'Error', type: ErrorResponse })
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @UseGuards(SameSiteWriteGuard)
  @ApiAcceptedResponse({ description: 'The batch is queued for counting' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED', type: ErrorResponse })
  @ApiForbiddenResponse({ description: 'FORBIDDEN_ORIGIN from another site', type: ErrorResponse })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED above 30 per page view or 600 per IP per minute',
    type: ErrorResponse,
  })
  @ApiServiceUnavailableResponse({
    description: 'SERVICE_UNAVAILABLE when the batch cannot be queued',
    type: ErrorResponse,
  })
  accept(@Body() body: PlayEventBatchBody, @Req() request: IncomingMessage): Promise<void> {
    return this.events.accept(body, clientIp(request));
  }
}
