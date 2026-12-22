import type { SwipeGame } from '@wgp/api-contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keepPlace, keptPlace } from './kept-place';

const games = (...slugs: string[]) => slugs.map((slug) => ({ slug }) as SwipeGame);
const slugsOf = (kept: ReturnType<typeof keptPlace>) => kept?.games.map(({ slug }) => slug);

describe('the kept place in the swipe feed', () => {
  beforeEach(() => {
    const fake = {
      state: { next: 'kept as it was' } as unknown,
      replaceState(state: unknown) {
        fake.state = state;
      },
    };
    vi.stubGlobal('history', fake);
    vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'navigate' }] });
  });

  it('is nothing on a first visit', () => {
    expect(keptPlace(games('a', 'b'))).toBeUndefined();
  });

  it('gives back the same order and card, and leaves the rest of the state alone', () => {
    keepPlace(games('c', 'a', 'b'), 1);

    const kept = keptPlace(games('a', 'b', 'c'));

    expect(slugsOf(kept)).toEqual(['c', 'a', 'b']);
    expect(kept?.current).toBe(1);
    expect(history.state).toMatchObject({ next: 'kept as it was' });
  });

  it('finds the card again when Games before it have left the feed, and adds new ones last', () => {
    keepPlace(games('a', 'b', 'c'), 2);

    const kept = keptPlace(games('d', 'c', 'b'));

    expect(slugsOf(kept)).toEqual(['b', 'c', 'd']);
    expect(kept?.current).toBe(1);
  });

  it('is forgotten when the page is reloaded, so the feed starts fresh', async () => {
    vi.resetModules();
    const fresh = await import('./kept-place');
    vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'reload' }] });
    fresh.keepPlace(games('c', 'a', 'b'), 1);

    expect(fresh.keptPlace(games('a', 'b', 'c'))).toBeUndefined();
    expect(fresh.keptPlace(games('a', 'b', 'c'))?.current).toBe(1);
  });

  it('keeps the end card at the end', () => {
    keepPlace(games('a', 'b'), 2);

    expect(keptPlace(games('a', 'b'))?.current).toBe(2);
  });
});
