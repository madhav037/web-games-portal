import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwipeFeed } from './swipe-feed';
import { swipeIcons } from './swipe-icons';

const render = (games: Parameters<typeof SwipeFeed>[0]['games']) =>
  renderToStaticMarkup(<SwipeFeed games={games} reportReasons={[]} icons={swipeIcons} />);

describe('/swipe without Games to show', () => {
  it('shows the empty state with Browse all games when no Game is approved', () => {
    const html = render([]);

    expect(html).toContain('No games here yet');
    expect(html).toMatch(/<a [^>]*href="\/browse"[^>]*>.*Browse all games<\/a>/);
    expect(html).not.toContain('<ol');
  });

  it('offers Try again and the Library when the list could not load', () => {
    const html = render(undefined);

    expect(html).toContain('Couldn’t load the games');
    expect(html).toContain('Try again');
    expect(html).toMatch(/href="\/library"/);
  });

  it('keeps Back and Home in both states', () => {
    for (const html of [render([]), render(undefined)]) {
      expect(html).toContain('aria-label="Back"');
      expect(html).toContain('aria-label="Home"');
    }
  });
});
