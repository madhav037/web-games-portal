import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { AppError, errorStatus } from './errors.js';
import { requestIdHeader } from './request-context.js';

export function sendError(response: ServerResponse, error: AppError): void {
  response.statusCode = errorStatus[error.code];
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
    sendError(host.switchToHttp().getResponse<ServerResponse>(), this.toAppError(exception));
  }

  private toAppError(exception: unknown): AppError {
    if (exception instanceof AppError) return exception;
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === HttpStatus.NOT_FOUND) return new AppError('NOT_FOUND', 'Not found');
      if (status >= 400 && status < 500)
        return new AppError('VALIDATION_FAILED', 'Invalid request');
    }
    this.logger.error(exception);
    return new AppError('INTERNAL_ERROR', 'Internal server error');
  }
}
