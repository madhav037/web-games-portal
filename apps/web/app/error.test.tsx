import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ErrorPage from './error';

describe('the error page', () => {
  const html = renderToStaticMarkup(<ErrorPage error={new Error('API down')} retry={() => {}} />);

  it('says something went wrong without leaking the error', () => {
    expect(html).toContain('Something went wrong');
    expect(html).not.toContain('API down');
  });

  it('gives the page one heading, read once', () => {
    expect(html.match(/Something went wrong/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Something went wrong<\/h1>/);
  });

  it('offers a retry and a way home', () => {
    expect(html).toMatch(/<button[^>]*>Try again<\/button>/);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Back to games<\/a>/);
  });
});
