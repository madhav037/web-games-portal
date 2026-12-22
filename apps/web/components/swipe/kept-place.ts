import type { SwipeGame } from '@wgp/api-contract';

const stateKey = 'swipeFeed';

type Kept = { slugs: string[]; current: number };

let firstInDocument = true;

function freshVisit(): boolean {
  const first = firstInDocument;
  firstInDocument = false;
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return first && entry?.type === 'reload';
}

function readKept(): Kept | undefined {
  const state = history.state as Record<string, unknown> | null;
  const kept = state?.[stateKey] as Partial<Kept> | undefined;
  return Array.isArray(kept?.slugs) && typeof kept.current === 'number'
    ? { slugs: kept.slugs, current: kept.current }
    : undefined;
}

export function keepPlace(games: SwipeGame[], current: number): void {
  const kept: Kept = { slugs: games.map(({ slug }) => slug), current };
  history.replaceState({ ...history.state, [stateKey]: kept }, '');
}

export function keptPlace(games: SwipeGame[]): { games: SwipeGame[]; current: number } | undefined {
  const kept = freshVisit() ? undefined : readKept();
  if (!kept) return undefined;
  const known = kept.slugs.flatMap((slug) => games.find((game) => game.slug === slug) ?? []);
  const added = games.filter(({ slug }) => !kept.slugs.includes(slug));
  const ordered = [...known, ...added];
  const slug = kept.slugs[kept.current];
  const found = ordered.findIndex((game) => game.slug === slug);
  return { games: ordered, current: found >= 0 ? found : Math.min(kept.current, ordered.length) };
}
