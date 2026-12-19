import { ApiError } from '@wgp/api-contract/api-error';
import type { ChatAccess } from '@wgp/api-contract/rooms';

const untilFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatChatPauseEnd = (until: string): string => untilFormat.format(new Date(until));

export function suspendedAccess(error: unknown): ChatAccess | null {
  if (!(error instanceof ApiError) || error.code !== 'CHAT_SUSPENDED') return null;
  const until = error.details.find(({ field }) => field === 'until')?.message;
  return until ? { state: 'paused', until } : { state: 'removed', until: null };
}
