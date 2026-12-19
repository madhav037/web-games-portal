import { describe, expect, it } from 'vitest';
import { recentsLast } from './recents-last';

const games = ['a', 'b', 'c', 'd'].map((slug) => ({ slug }));

describe('recentsLast', () => {
  it('moves Games played on this device to the end, keeping the server order in both parts', () => {
    expect(recentsLast(games, [{ slug: 'c' }, { slug: 'a' }]).map(({ slug }) => slug)).toEqual([
      'b',
      'd',
      'a',
      'c',
    ]);
  });

  it('keeps the server order when nothing was played here', () => {
    expect(recentsLast(games, [])).toEqual(games);
  });

  it('ignores Recently played Games that are not in the feed', () => {
    expect(recentsLast(games, [{ slug: 'z' }])).toEqual(games);
  });
});
