import type { SwipeFeedTurnedDownReason } from '@wgp/api-contract/admin';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwipeFeedMarker } from './status-pill';

const render = (
  approved: boolean | null,
  suggested: boolean,
  turnedDownReason: SwipeFeedTurnedDownReason | null = null,
) =>
  renderToStaticMarkup(
    <SwipeFeedMarker
      approved={approved}
      suggested={suggested}
      turnedDownReason={turnedDownReason}
    />,
  );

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

  it('says why a Game was turned down', () => {
    expect(render(false, true, 'hold-or-aim')).toContain('Turned down: Needs holding or aiming');
  });

  it('marks nothing for a Game turned down without a reason or never suggested', () => {
    expect(render(false, true)).toBe('');
    expect(render(null, false)).toBe('');
  });
});
