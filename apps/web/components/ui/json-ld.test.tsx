import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { JsonLd } from './json-ld';

const scriptOf = (html: string) =>
  /^<script type="application\/ld\+json">(.*)<\/script>$/s.exec(html)?.[1] ?? '';

describe('structured data in the page', () => {
  it('renders the items as one schema.org graph in a JSON-LD script', () => {
    const html = renderToStaticMarkup(
      <JsonLd items={[{ '@type': 'WebSite', name: 'Playnest' }]} />,
    );

    expect(JSON.parse(scriptOf(html))).toEqual({
      '@context': 'https://schema.org',
      '@graph': [{ '@type': 'WebSite', name: 'Playnest' }],
    });
  });

  it('cannot be closed early by text that contains a closing script tag', () => {
    const name = 'Evil</script><script>alert(1)</script>';
    const html = renderToStaticMarkup(<JsonLd items={[{ '@type': 'VideoGame', name }]} />);

    expect(html.match(/<\/script>/gi)).toHaveLength(1);
    expect(JSON.parse(scriptOf(html))['@graph'][0].name).toBe(name);
  });
});
