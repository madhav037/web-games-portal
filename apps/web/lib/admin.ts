import { ApiError } from '@wgp/api-contract/api-error';
import {
  type AdminApiClient,
  createAdminApiClient,
  type GameStatus,
  type HiddenReason,
  type ReportReasonKey,
  type SwipeFeedCheck,
} from '@wgp/api-contract/admin';
import { browserClientOptions } from './browser-api';

export function adminApi(signal?: AbortSignal): AdminApiClient {
  return createAdminApiClient(browserClientOptions(signal));
}

export type AdminGate = 'not-found' | 'setup-required' | 'required' | 'unavailable';

const gates: Partial<Record<string, AdminGate>> = {
  NOT_SIGNED_IN: 'not-found',
  NOT_FOUND: 'not-found',
  SECOND_FACTOR_SETUP_REQUIRED: 'setup-required',
  SECOND_FACTOR_REQUIRED: 'required',
  ADMIN_NOT_CONFIGURED: 'unavailable',
};

export function adminGate(error: unknown): AdminGate | undefined {
  return error instanceof ApiError ? gates[error.code] : undefined;
}

const hiddenReasons: Record<HiddenReason, string> = {
  manual: 'Hidden by an admin',
  brand: 'Brand filter',
  notFamilySafe: 'Family-safe filter',
  unsupportedHost: 'Unsupported host',
  removedFromFeed: 'Removed by its Feed',
};

export function statusReason(status: GameStatus, reason: HiddenReason | null): string | null {
  if (status === 'broken') return 'Health check';
  return status === 'hidden' && reason ? hiddenReasons[reason] : null;
}

const orientationLabels: Record<string, string> = {
  portrait: 'Portrait',
  both: 'Portrait or landscape',
  landscape: 'Landscape only',
};

const says = (match: string | null) => `How to play says “${match ?? ''}”`;

export function swipeFeedCheckLabel({ rule, passed, match }: SwipeFeedCheck): string {
  switch (rule) {
    case 'phone':
      return passed ? 'Plays on phones' : 'Not on phones';
    case 'orientation':
      return (match && orientationLabels[match]) ?? 'No orientation from the Feed';
    case 'noClashingControls':
      return passed ? 'No swipe, drag, joystick or keyboard words' : says(match);
    case 'tapTag':
      return passed ? `Tag: ${match ?? ''}` : 'No tap Tag';
    case 'tapWords':
      return passed ? says(match) : 'How to play doesn’t say tap or click';
  }
}

export const groupedKey = (key: string): string => key.match(/.{1,4}/g)?.join(' ') ?? key;

const reportReasonLabels: Record<ReportReasonKey, string> = {
  'not-loading': 'Won’t load',
  stuck: 'Stuck',
  'not-family-safe': 'Not family-safe',
  other: 'Other',
};

export const reportReasonLabel = (reason: ReportReasonKey): string => reportReasonLabels[reason];

const timeSteps: [Intl.RelativeTimeFormatUnit, number][] = [
  ['minute', 60],
  ['hour', 24],
  ['day', Number.POSITIVE_INFINITY],
];

export function timeAgo(at: Date, now: Date): string {
  const format = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });
  let amount = Math.max(0, Math.round((now.getTime() - at.getTime()) / 60_000));
  if (amount === 0) return 'just now';
  for (const [unit, size] of timeSteps) {
    if (amount < size) return format.format(-amount, unit);
    amount = Math.round(amount / size);
  }
  return format.format(-amount, 'day');
}
