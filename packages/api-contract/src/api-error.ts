import type { components } from './generated/schema.js';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: components['schemas']['ErrorCode'],
    readonly requestId: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
