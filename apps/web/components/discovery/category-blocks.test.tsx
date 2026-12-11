import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CategoryBlocks } from './category-blocks';

const ours = 'http://127.0.0.1:3007/thumbnails/thumbnails/v1/game-1/fedcba9876543210';
const srcSet = `${ours}/w160.webp 160w, ${ours}/w320.webp 320w`;
const feedArt = 'https://static.playgama.com/game-2/icon/art';

function imgOf(thumbnailUrl: string, thumbnailSrcSet: string | null) {
  const html = renderToStaticMarkup(
    <CategoryBlocks
      categories={[{ slug: 'puzzle', name: 'Puzzle', gameCount: 3, thumbnailUrl, thumbnailSrcSet }]}
    />,
  );
  return /<img[^>]*>/.exec(html)?.[0] ?? '';
}

describe('a Category block', () => {
  it('renders our srcset with sizes when the API sent one', () => {
    const img = imgOf(`${ours}/w640.webp`, srcSet);
    expect(img).toContain(`src="${ours}/w640.webp"`);
    expect(img).toContain(`srcSet="${srcSet}"`);
    expect(img).toContain('sizes="(min-width: 768px) 92px, 66px"');
  });

  it("keeps the Playgama width rewrite for the Feed's art", () => {
    expect(imgOf(feedArt, null)).toContain(`srcSet="${feedArt}?width=160 160w`);
  });
});
