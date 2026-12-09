import { AppError } from '../../common/errors.js';
import { tagSlugPattern } from './tag.dto.js';

export function encodeTagCursor(slug: string): string {
  return Buffer.from(slug).toString('base64url');
}

export function decodeTagCursor(cursor: string): string {
  const slug = Buffer.from(cursor, 'base64url').toString('utf8');
  if (tagSlugPattern.test(slug)) return slug;
  throw new AppError('VALIDATION_FAILED', 'Invalid request', [
    { field: 'cursor', message: 'cursor must be a meta.nextCursor value from a previous page' },
  ]);
}
