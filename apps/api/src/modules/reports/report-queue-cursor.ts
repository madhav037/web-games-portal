import { invalidCursor } from '../../common/page.js';

export interface ReportQueueCursor {
  newestAtMicros: string;
  gameId: string;
}

const cursorPattern =
  /^(\d{1,17})\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export function encodeReportQueueCursor({ newestAtMicros, gameId }: ReportQueueCursor): string {
  return Buffer.from(`${newestAtMicros}.${gameId}`).toString('base64url');
}

export function decodeReportQueueCursor(cursor: string): ReportQueueCursor {
  const match = cursorPattern.exec(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (!match?.[1] || !match[2]) throw invalidCursor();
  return { newestAtMicros: match[1], gameId: match[2] };
}
