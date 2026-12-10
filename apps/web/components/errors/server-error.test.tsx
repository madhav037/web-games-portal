import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ServerError } from './server-error';

describe('the error page', () => {
  const html = renderToStaticMarkup(<ServerError retry={() => {}} gameBar={false} />);

  it('says the page hit a snag', () => {
    expect(html).toMatch(/<h1[^>]*>Hit a snag<\/h1>/);
  });

  it('makes Try again the one sun action and offers a way home', () => {
    expect(html).toMatch(/<button[^>]*sun-surface[^>]*>Try again<\/button>/);
    expect(html.match(/sun-surface/g)).toHaveLength(1);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>.*Home<\/a>/);
  });

  it('leaves room for the games played on this device', () => {
    expect(html).toContain('Keep playing');
  });

  it('keeps the logo and the back button where the site header is hidden', () => {
    const onGamePage = renderToStaticMarkup(<ServerError retry={() => {}} gameBar />);

    expect(html).not.toContain('aria-label="Back to games"');
    expect(onGamePage).toContain('aria-label="Back to games"');
  });
});
