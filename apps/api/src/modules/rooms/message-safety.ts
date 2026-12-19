import {
  RegExpMatcher,
  TextCensor,
  asteriskCensorStrategy,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

export const refusalReasons = ['link', 'contact', 'image'] as const;
export type RefusalReason = (typeof refusalReasons)[number];
export type MessageCheck = { body: string } | { refused: RefusalReason };

const topLevelDomains =
  'com|net|org|io|gg|co|tv|xyz|app|dev|info|ly|link|site|online|live|ru|uk|us|de|biz|club|fun|shop|store|games?';

const refusals: [RefusalReason, RegExp][] = [
  ['image', /\bdata:[a-z]+\//u],
  ['image', /[\p{L}\p{N}_-]\.(?:png|jpe?g|gif|webp|bmp|svg|heic|avif|tiff?|ico)\b/u],
  ['contact', /[^\s@]+@[^\s@]+\.[^\s@]+/u],
  ['contact', /\b(?:mailto|tel|sms):/u],
  ['contact', /\p{Nd}(?:[\s\p{P}+]*\p{Nd}){6,}/u],
  ['link', /\b[a-z][a-z0-9+.-]*:\/\//u],
  ['link', /\bwww\./u],
  ['link', new RegExp(`[\\p{L}\\p{N}-]\\.(?:${topLevelDomains})\\b`, 'u')],
];

const spacedLetters = /(?<!\p{L})\p{L}(?:[\s._*-]\p{L}(?!\p{L})){2,}/gu;

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});
const censor = new TextCensor().setStrategy(asteriskCensorStrategy());

export function cleanText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value
    .replace(/[\t\n\v\f\r]/gu, ' ')
    .replace(/(?!\u200d)[\p{Cc}\p{Cf}]/gu, '')
    .trim();
}

function mask(text: string): string {
  const masked = censor.applyTo(text, matcher.getAllMatches(text, true));
  return masked.replace(spacedLetters, (run) =>
    matcher.hasMatch(run.replace(/[^\p{L}]/gu, '')) ? '*'.repeat(run.length) : run,
  );
}

export function checkMessage(text: string): MessageCheck {
  const plain = text.normalize('NFKC').toLowerCase();
  const refused = refusals.find(([, pattern]) => pattern.test(plain));
  return refused ? { refused: refused[0] } : { body: mask(text) };
}

export function isSafeChatName(name: string): boolean {
  const checked = checkMessage(name);
  return 'body' in checked && checked.body === name;
}
