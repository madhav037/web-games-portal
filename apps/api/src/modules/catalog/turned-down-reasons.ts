import type { SwipeFeedTurnedDownReason } from '@wgp/db';

export const turnedDownReasonKey = {
  swipeOrDrag: 'swipe-or-drag',
  holdOrAim: 'hold-or-aim',
  doesNotFitUpright: 'does-not-fit-upright',
  slowOrBroken: 'slow-or-broken',
  adsInTheWay: 'ads-in-the-way',
  notFamilySafe: 'not-family-safe',
  notFun: 'not-fun',
  other: 'other',
} as const satisfies Record<SwipeFeedTurnedDownReason, string>;

export type TurnedDownReasonKey = (typeof turnedDownReasonKey)[SwipeFeedTurnedDownReason];

export const turnedDownReasonKeys = Object.values(turnedDownReasonKey);

export const storedTurnedDownReason = Object.fromEntries(
  Object.entries(turnedDownReasonKey).map(([stored, key]) => [key, stored]),
) as Record<TurnedDownReasonKey, SwipeFeedTurnedDownReason>;
