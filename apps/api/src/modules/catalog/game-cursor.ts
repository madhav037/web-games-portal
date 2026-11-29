import { AppError } from '../../common/errors.js';

export interface GameCursor {
  publishedAt: Date;
  id: string;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function encodeGameCursor({ publishedAt, id }: GameCursor): string {
  return Buffer.from(JSON.stringify([publishedAt.toISOString(), id])).toString('base64url');
}

export function decodeGameCursor(cursor: string): GameCursor {
  const value = parseJson(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (Array.isArray(value) && value.length === 2) {
    const [publishedAt, id]: unknown[] = value;
    if (typeof publishedAt === 'string' && typeof id === 'string' && uuidPattern.test(id)) {
      const date = new Date(publishedAt);
      if (!Number.isNaN(date.getTime())) return { publishedAt: date, id };
    }
  }
  throw new AppError('VALIDATION_FAILED', 'Invalid request', [
    { field: 'cursor', message: 'cursor must be a meta.nextCursor value from a previous page' },
  ]);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
