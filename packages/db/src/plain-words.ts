export function normalisedPadded(text: string): string {
  const plain = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${plain} `;
}

export function firstWordIn(text: string, words: readonly string[]): string | null {
  const haystack = normalisedPadded(text);
  return words.find((word) => haystack.includes(normalisedPadded(word))) ?? null;
}
