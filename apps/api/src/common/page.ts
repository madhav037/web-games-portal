import { AppError } from './errors.js';

export class Page<T> {
  constructor(
    readonly items: T[],
    readonly nextCursor: string | null,
  ) {}
}

export function invalidCursor(): AppError {
  return new AppError('VALIDATION_FAILED', 'Invalid request', [
    { field: 'cursor', message: 'cursor must be a meta.nextCursor value from a previous page' },
  ]);
}
