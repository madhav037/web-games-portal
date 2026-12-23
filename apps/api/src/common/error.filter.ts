import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { captureError } from '@wgp/observability';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppError, errorStatus } from './errors.js';
import { requestIdHeader, routeTemplate } from './request-context.js';

const prismaUnreachableCodes = ['P1001', 'P1002', 'P1008', 'P1017'];
const socketFailureCodes = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT'];
const postgresShutdownCodes = ['57P01', '57P02', '57P03'];
const databaseUnreachableCodes = new Set([
  ...prismaUnreachableCodes,
  ...socketFailureCodes,
  ...postgresShutdownCodes,
]);
const pgPoolLostConnectionMessage = 'Connection terminated';
const pgUnansweredMessages = new Set([
  'Query read timeout',
  'timeout exceeded when trying to connect',
]);
const redisUnreachableMessages = new Set(['Command timed out', 'Connection is closed.']);
const redisGaveUpName = 'MaxRetriesPerRequestError';

function isDependencyUnreachable(exception: unknown): boolean {
  if (!(exception instanceof Error)) return false;
  if (exception.message.startsWith(pgPoolLostConnectionMessage)) return true;
  if (pgUnansweredMessages.has(exception.message)) return true;
  if (redisUnreachableMessages.has(exception.message) || exception.name === redisGaveUpName) {
    return true;
  }
  return 'code' in exception && databaseUnreachableCodes.has(String(exception.code));
}

export function sendError(
  response: ServerResponse,
  error: AppError,
  status: number = errorStatus[error.code],
): void {
  response.statusCode = status;
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(
    JSON.stringify({
      error: {
        code: error.code,
        message: error.message,
        requestId: response.getHeader(requestIdHeader),
        details: error.details,
      },
    }),
  );
}

export function sendNotFound(_request: unknown, response: ServerResponse): void {
  sendError(response, new AppError('NOT_FOUND', 'Not found'));
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<ServerResponse>();
    if (exception instanceof AppError) return sendError(response, exception);
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === HttpStatus.NOT_FOUND) return sendNotFound(undefined, response);
      if (status >= 400 && status < 500) {
        return sendError(response, new AppError('VALIDATION_FAILED', 'Invalid request'), status);
      }
    }
    this.logger.error(exception);
    if (isDependencyUnreachable(exception)) {
      return sendError(response, new AppError('SERVICE_UNAVAILABLE', 'Service unavailable'));
    }
    const request = host.switchToHttp().getRequest<IncomingMessage>();
    captureError(exception, {
      requestId: String(response.getHeader(requestIdHeader)),
      method: request.method ?? 'unknown',
      route: routeTemplate(request),
    });
    sendError(response, new AppError('INTERNAL_ERROR', 'Internal server error'));
  }
}
