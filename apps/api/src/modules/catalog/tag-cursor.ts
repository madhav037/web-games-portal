import { invalidCursor } from '../../common/page.js';
import { slugPattern } from '../../common/slug.js';

export function encodeTagCursor(slug: string): string {
  return Buffer.from(slug).toString('base64url');
}

export function decodeTagCursor(cursor: string): string {
  const slug = Buffer.from(cursor, 'base64url').toString('utf8');
  if (slugPattern.test(slug)) return slug;
  throw invalidCursor();
}
