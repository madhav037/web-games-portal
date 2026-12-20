export function firstSentence(text: string | null): string | null {
  if (!text) return null;
  const sentence = /^.*?[.!?](\s|$)/.exec(text)?.[0] ?? text;
  return sentence.trim();
}
