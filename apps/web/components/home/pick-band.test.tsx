import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PickBand } from './pick-band';

const ours = 'http://127.0.0.1:3007/thumbnails/thumbnails/v1/game-1/0123456789abcdef';
const srcSet = `${ours}/w480.webp 480w, ${ours}/w1280.webp 1280w`;
const feedArt = 'https://static.playgama.com/game-1/big-preview/art';

function render(thumbnailUrl: string, thumbnailSrcSet: string | null): string {
  return renderToStaticMarkup(
    <PickBand
      game={{ slug: 'game-1', title: 'Game 1', thumbnailUrl, thumbnailSrcSet }}
      label="Pick"
    >
      <p>Today</p>
    </PickBand>,
  );
}

describe("the Today's pick band", () => {
  it('renders our srcset with sizes and no separate mobile source', () => {
    const html = render(`${ours}/w640.webp`, srcSet);
    expect(html).not.toContain('<source');
    expect(html).toContain(`srcSet="${srcSet}"`);
    expect(html).toContain('sizes="(min-width: 1024px) 760px, 100vw"');
  });

  it("sizes the Feed's art through the Playgama width rewrite from 480 px up", () => {
    expect(render(feedArt, null)).toContain(
      `srcSet="${feedArt}?width=480 480w, ${feedArt}?width=960 960w, ${feedArt}?width=1280 1280w"`,
    );
  });
});
