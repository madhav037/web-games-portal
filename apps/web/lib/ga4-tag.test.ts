import { describe, expect, it } from 'vitest';
import { pageViewParams } from './ga4-tag';

describe('pageViewParams', () => {
  it('sends the origin and path with the title, never a query or hash', () => {
    expect(
      pageViewParams({
        origin: 'https://playnest.example',
        path: '/game/master-chess',
        title: 'Master Chess: play free on Playnest',
        referrer: '',
      }),
    ).toEqual({
      page_location: 'https://playnest.example/game/master-chess',
      page_title: 'Master Chess: play free on Playnest',
    });
  });

  it('sends the referrer without its query or hash', () => {
    expect(
      pageViewParams({
        origin: 'https://playnest.example',
        path: '/category/puzzle',
        title: 'Puzzle games',
        referrer: 'https://playnest.example/search?q=secret#top',
      }).page_referrer,
    ).toBe('https://playnest.example/search');
  });
});
