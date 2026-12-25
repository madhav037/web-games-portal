import { ApiError } from '@wgp/api-contract/api-error';
import {
  type AdminApiClient,
  type ChatReportReasonKey,
  createAdminApiClient,
  type NextChatStrike,
  type GameStatus,
  type HiddenReason,
  type ReportReasonKey,
  type SwipeFeedCheck,
  type SwipeFeedTurnedDownReason,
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
  lowQuality: 'Low quality',
  duplicate: 'Same game on another Feed',
};

const hiddenExplanations: Record<Exclude<HiddenReason, 'manual'>, string> = {
  brand: 'The Feed sync’s brand filter hides it. Change the filter file’s allowlist to show it.',
  notFamilySafe:
    'The Feed sync’s Family-safe filter hides it. Change the filter file’s allowlist to show it.',
  unsupportedHost: 'Its Feed host is not supported, so the Feed sync hides it.',
  removedFromFeed: 'Its Feed no longer lists it, so the Feed sync hides it.',
  lowQuality:
    'Its Feed’s quality score is below the filter file’s floor, so the Feed sync hides it. Change the floor or the allowlist to show it.',
  duplicate:
    'A Feed earlier in the priority list has an active Game with the same title, so the Feed sync hides this copy. It comes back when that copy stops being active.',
};

export function hiddenBecause(reason: Exclude<HiddenReason, 'manual'>): string {
  return hiddenExplanations[reason];
}

export function statusReason(
  status: GameStatus,
  reason: HiddenReason | null,
  needsCheck = false,
): string | null {
  if (status === 'broken') return needsCheck ? 'Fixed? Check it' : 'Health check';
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
      if (!passed) return says(match);
      return match
        ? `Says “${match}”, but also tap or click`
        : 'No swipe, drag, joystick or keyboard words';
    case 'noClashingTag':
      return `Tag: ${match ?? ''}`;
    case 'noWeakerControls':
      return says(match);
    case 'tapGenre':
      return 'Genre: idle or clicker';
    case 'tapTag':
      return passed ? `Tag: ${match ?? ''}` : 'No tap Tag';
    case 'tapWords':
      return passed ? says(match) : 'How to play doesn’t say tap or click';
  }
}

const turnedDownReasonLabels: Record<SwipeFeedTurnedDownReason, string> = {
  'swipe-or-drag': 'Needs a swipe or drag',
  'hold-or-aim': 'Needs holding or aiming',
  'does-not-fit-upright': 'Doesn’t fit upright',
  'slow-or-broken': 'Slow or broken',
  'ads-in-the-way': 'Ads in the way',
  'not-family-safe': 'Not family-safe',
  'not-fun': 'Not fun',
  other: 'Other',
};

export const turnedDownReasonLabel = (reason: SwipeFeedTurnedDownReason): string =>
  turnedDownReasonLabels[reason];

export const groupedKey = (key: string): string => key.match(/.{1,4}/g)?.join(' ') ?? key;

const reportReasonLabels: Record<ReportReasonKey, string> = {
  'not-loading': 'Won’t load',
  stuck: 'Stuck',
  'not-family-safe': 'Not family-safe',
  other: 'Other',
};

export const reportReasonLabel = (reason: ReportReasonKey): string => reportReasonLabels[reason];

const chatReasonLabels: Record<ChatReportReasonKey, string> = {
  bullying: 'Bullying',
  sexual: 'Sexual',
  'personal-info': 'Personal info',
  spam: 'Spam',
  'under-13': 'Under 13',
  other: 'Other',
};

export const chatReasonLabel = (reason: ChatReportReasonKey): string => chatReasonLabels[reason];

const strikeOutcomes: Record<NextChatStrike, string> = {
  'pause-24h': 'chat paused for 24 hours',
  'pause-7d': 'chat paused for 7 days',
  remove: 'chat access removed until an admin restores it',
};

export const strikeOutcome = (next: NextChatStrike): string => strikeOutcomes[next];

const ordinalSuffixes: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: 'st',
  two: 'nd',
  few: 'rd',
};

export function ordinal(count: number): string {
  const rule = new Intl.PluralRules('en-US', { type: 'ordinal' }).select(count);
  return `${count}${ordinalSuffixes[rule] ?? 'th'}`;
}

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
