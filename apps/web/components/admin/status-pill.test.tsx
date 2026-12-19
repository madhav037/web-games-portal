import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwipeFeedMarker } from './status-pill';

const render = (approved: boolean | null, suggested: boolean) =>
  renderToStaticMarkup(<SwipeFeedMarker approved={approved} suggested={suggested} />);

describe('the Games list swipe feed marker', () => {
  it('marks an approved Game "In feed"', () => {
    const html = render(true, true);

    expect(html).toContain('title="In swipe feed"');
    expect(html).toContain('In feed');
    expect(html).toContain('<svg');
  });

  it('marks a suggested Game nobody reviewed "Review"', () => {
    const html = render(null, true);

    expect(html).toContain('title="Swipe: suggested"');
    expect(html).toContain('Review');
  });

  it('marks nothing for a Game turned down or never suggested', () => {
    expect(render(false, true)).toBe('');
    expect(render(null, false)).toBe('');
  });
});
