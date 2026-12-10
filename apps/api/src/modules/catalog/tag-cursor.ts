import { invalidCursor } from '../../common/page.js';
import { tagSlugPattern } from './tag.dto.js';

export function encodeTagCursor(slug: string): string {
  return Buffer.from(slug).toString('base64url');
}

export function decodeTagCursor(cursor: string): string {
  const slug = Buffer.from(cursor, 'base64url').toString('utf8');
  if (tagSlugPattern.test(slug)) return slug;
  throw invalidCursor();
}
