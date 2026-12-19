import type { GameOrientation } from './generated/client.js';
import { firstWordIn } from './plain-words.js';

export const swipeFeedClashWords = [
  'swipe',
  'swipes',
  'swiping',
  'drag',
  'drags',
  'dragging',
  'slide',
  'slides',
  'sliding',
  'joystick',
  'arrow keys',
  'arrow key',
  'wasd',
  'keyboard',
  'tilt',
  'tilting',
  'hold and move',
];

export const swipeFeedTapWords = ['tap', 'taps', 'tapping', 'click', 'clicks', 'clicking'];

export const swipeFeedTapTags = ['clicker', 'tap', 'one-button', 'idle'];

const feedsWithoutControlText = new Set(['GamePix']);

export const swipeFeedRules = [
  'phone',
  'orientation',
  'noClashingControls',
  'tapTag',
  'tapWords',
] as const;

export type SwipeFeedRule = (typeof swipeFeedRules)[number];

export interface SwipeFeedCheck {
  rule: SwipeFeedRule;
  passed: boolean;
  match: string | null;
}

export interface SwipeFeedFacts {
  feedName: string;
  playsOnPhone: boolean;
  orientation: GameOrientation | null;
  howToPlay: string | null;
  tags: readonly string[];
}

const tapRules: readonly SwipeFeedRule[] = ['tapTag', 'tapWords'];

export function swipeFeedChecks(facts: SwipeFeedFacts): SwipeFeedCheck[] {
  const checks: SwipeFeedCheck[] = [
    { rule: 'phone', passed: facts.playsOnPhone, match: null },
    {
      rule: 'orientation',
      passed: facts.orientation === 'portrait' || facts.orientation === 'both',
      match: facts.orientation,
    },
  ];
  if (feedsWithoutControlText.has(facts.feedName)) {
    return checks;
  }
  const howToPlay = facts.howToPlay ?? '';
  const clash = firstWordIn(howToPlay, swipeFeedClashWords);
  checks.push({ rule: 'noClashingControls', passed: clash === null, match: clash });
  const tag = swipeFeedTapTags.find((tapTag) => facts.tags.includes(tapTag)) ?? null;
  const word = firstWordIn(howToPlay, swipeFeedTapWords);
  if (tag) checks.push({ rule: 'tapTag', passed: true, match: tag });
  if (word) checks.push({ rule: 'tapWords', passed: true, match: word });
  if (!tag && !word) {
    checks.push(
      { rule: 'tapTag', passed: false, match: null },
      { rule: 'tapWords', passed: false, match: null },
    );
  }
  return checks;
}

export function isSwipeFeedSuggestion(facts: SwipeFeedFacts): boolean {
  const checks = swipeFeedChecks(facts);
  const tapChecks = checks.filter(({ rule }) => tapRules.includes(rule));
  return (
    checks.every(({ rule, passed }) => passed || tapRules.includes(rule)) &&
    (tapChecks.length === 0 || tapChecks.some(({ passed }) => passed))
  );
}
