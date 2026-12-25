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
  'tilt',
  'tilting',
  'hold and move',
];

export const swipeFeedKeyboardWords = ['arrow keys', 'arrow key', 'wasd', 'keyboard'];

export const swipeFeedWeakerWords = [
  'hold',
  'aim',
  'draw',
  'pull',
  'release',
  'connect',
  'rotate',
  'pinch',
  'zoom',
  'scroll',
  'steer',
  'move the cursor',
];

export const swipeFeedClashTag = 'swipe';

export const swipeFeedTapWords = ['tap', 'taps', 'tapping', 'click', 'clicks', 'clicking'];

export const swipeFeedTapTags = ['clicker', 'tap', 'one-button', 'idle'];

const feedsWithoutControlText = new Set(['GamePix']);

export const swipeFeedRules = [
  'phone',
  'orientation',
  'noClashingControls',
  'noClashingTag',
  'noWeakerControls',
  'tapGenre',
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
  hasTapGenre: boolean;
}

const tapRules: readonly SwipeFeedRule[] = ['tapGenre', 'tapTag', 'tapWords'];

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
  const tag = swipeFeedTapTags.find((tapTag) => facts.tags.includes(tapTag)) ?? null;
  const word = firstWordIn(howToPlay, swipeFeedTapWords);
  const clash = firstWordIn(howToPlay, swipeFeedClashWords);
  const keyboard = firstWordIn(howToPlay, swipeFeedKeyboardWords);
  const keyboardIsOptional = facts.playsOnPhone && word !== null;
  checks.push({
    rule: 'noClashingControls',
    passed: clash === null && (keyboard === null || keyboardIsOptional),
    match: clash ?? keyboard,
  });
  if (facts.tags.includes(swipeFeedClashTag)) {
    checks.push({ rule: 'noClashingTag', passed: false, match: swipeFeedClashTag });
  }
  const weaker = firstWordIn(howToPlay, swipeFeedWeakerWords);
  if (weaker) checks.push({ rule: 'noWeakerControls', passed: false, match: weaker });
  if (tag) checks.push({ rule: 'tapTag', passed: true, match: tag });
  if (word) checks.push({ rule: 'tapWords', passed: true, match: word });
  if (!tag && !word && facts.hasTapGenre) {
    checks.push({ rule: 'tapGenre', passed: true, match: null });
  } else if (!tag && !word) {
    checks.push(
      { rule: 'tapTag', passed: false, match: null },
      { rule: 'tapWords', passed: false, match: null },
    );
  }
  return checks;
}

export function swipeFeedRank(facts: SwipeFeedFacts): number | null {
  const checks = swipeFeedChecks(facts);
  const failed = (failedRule: SwipeFeedRule) =>
    checks.some(({ rule, passed }) => rule === failedRule && !passed);
  const tapChecks = checks.filter(({ rule }) => tapRules.includes(rule));
  if (
    failed('phone') ||
    facts.orientation === 'landscape' ||
    failed('noClashingControls') ||
    failed('noClashingTag') ||
    (tapChecks.length > 0 && !tapChecks.some(({ passed }) => passed))
  ) {
    return null;
  }
  if (facts.orientation === null) return 5;
  if (feedsWithoutControlText.has(facts.feedName)) return 4;
  if (failed('noWeakerControls')) return 3;
  return facts.orientation === 'both' ? 2 : 1;
}

export function isSwipeFeedSuggestion(facts: SwipeFeedFacts): boolean {
  return swipeFeedRank(facts) !== null;
}
