export function recentsLast<T extends { slug: string }>(
  games: T[],
  recent: readonly { slug: string }[],
): T[] {
  const played = new Set(recent.map(({ slug }) => slug));
  return [
    ...games.filter(({ slug }) => !played.has(slug)),
    ...games.filter(({ slug }) => played.has(slug)),
  ];
}
