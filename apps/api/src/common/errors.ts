import { HttpStatus } from '@nestjs/common';

export const errorStatus = {
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  GAME_NOT_FOUND: HttpStatus.NOT_FOUND,
  TAG_NOT_FOUND: HttpStatus.NOT_FOUND,
  CHALLENGE_NOT_FOUND: HttpStatus.NOT_FOUND,
  NOT_SIGNED_IN: HttpStatus.UNAUTHORIZED,
  FORBIDDEN_ORIGIN: HttpStatus.FORBIDDEN,
  AGE_REQUIRED: HttpStatus.FORBIDDEN,
  LINK_EXPIRED: HttpStatus.GONE,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
  SERVICE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  EMAIL_NOT_SENT: HttpStatus.SERVICE_UNAVAILABLE,
} as const satisfies Record<string, HttpStatus>;

export type ErrorCode = keyof typeof errorStatus;

export interface ErrorDetail {
  field: string;
  message: string;
}

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
  }
}
