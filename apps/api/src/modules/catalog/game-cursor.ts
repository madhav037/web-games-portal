import { AppError } from '../../common/errors.js';

export interface GameCursor {
  publishedAt: Date;
  id: string;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

// shortcut: the cursor keeps milliseconds, so a published_at written with microseconds (SQL now()) could repeat a Game across pages; carry microseconds once a non-Prisma writer sets published_at
export function encodeGameCursor({ publishedAt, id }: GameCursor): string {
  return Buffer.from(JSON.stringify([publishedAt.toISOString(), id])).toString('base64url');
}

export function decodeGameCursor(cursor: string): GameCursor {
  const value = parseJson(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (Array.isArray(value) && value.length === 2) {
    const [publishedAt, id]: unknown[] = value;
    if (typeof publishedAt === 'string' && typeof id === 'string' && uuidPattern.test(id)) {
      const date = new Date(publishedAt);
      if (isoPattern.test(publishedAt) && date.toISOString() === publishedAt) {
        return { publishedAt: date, id };
      }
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
