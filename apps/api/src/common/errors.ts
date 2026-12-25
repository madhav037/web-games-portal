import { HttpStatus } from '@nestjs/common';

export const errorStatus = {
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  GAME_NOT_FOUND: HttpStatus.NOT_FOUND,
  TAG_NOT_FOUND: HttpStatus.NOT_FOUND,
  CHALLENGE_NOT_FOUND: HttpStatus.NOT_FOUND,
  ROOM_NOT_FOUND: HttpStatus.NOT_FOUND,
  ROOM_FULL: HttpStatus.CONFLICT,
  ROOM_CLOSED: HttpStatus.GONE,
  REMOVED_FROM_ROOM: HttpStatus.FORBIDDEN,
  NOT_ROOM_OWNER: HttpStatus.FORBIDDEN,
  NOT_ROOM_MEMBER: HttpStatus.FORBIDDEN,
  CHAT_NAME_REQUIRED: HttpStatus.CONFLICT,
  FRIEND_LINK_NOT_FOUND: HttpStatus.NOT_FOUND,
  FRIEND_LIMIT_REACHED: HttpStatus.CONFLICT,
  VOICE_OFF: HttpStatus.NOT_FOUND,
  VOICE_SEAT_GONE: HttpStatus.CONFLICT,
  VOICE_MOVED: HttpStatus.CONFLICT,
  VOICE_FULL: HttpStatus.CONFLICT,
  MESSAGE_BLOCKED: HttpStatus.UNPROCESSABLE_ENTITY,
  REPORT_TARGET_NOT_FOUND: HttpStatus.NOT_FOUND,
  BLOCK_LIMIT_REACHED: HttpStatus.CONFLICT,
  CHAT_SUSPENDED: HttpStatus.FORBIDDEN,
  NOT_SIGNED_IN: HttpStatus.UNAUTHORIZED,
  ACCOUNT_CHANGED: HttpStatus.CONFLICT,
  FORBIDDEN_ORIGIN: HttpStatus.FORBIDDEN,
  AGE_REQUIRED: HttpStatus.FORBIDDEN,
  LINK_EXPIRED: HttpStatus.GONE,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
  SERVICE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  EMAIL_NOT_SENT: HttpStatus.SERVICE_UNAVAILABLE,
  SECOND_FACTOR_SETUP_REQUIRED: HttpStatus.FORBIDDEN,
  SECOND_FACTOR_REQUIRED: HttpStatus.FORBIDDEN,
  SECOND_FACTOR_INVALID: HttpStatus.BAD_REQUEST,
  ADMIN_NOT_CONFIGURED: HttpStatus.SERVICE_UNAVAILABLE,
  GAME_STATUS_LOCKED: HttpStatus.CONFLICT,
  GAME_CHANGED: HttpStatus.CONFLICT,
  GAME_NOT_SWIPE_READY: HttpStatus.CONFLICT,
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
