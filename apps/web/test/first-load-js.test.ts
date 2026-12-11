import { describe, expect, it } from 'vitest';
import { firstLoadScripts } from '../../../infra/ci/first-load-js.mjs';

const app = '<script src="/_next/static/chunks/main-app.js" async=""></script>';

describe('firstLoadScripts', () => {
  it('lists the /_next/static/ scripts a page loads', () => {
    const page = '<script src="/_next/static/chunks/app/page.js?dpl=abc" async=""></script>';

    expect(firstLoadScripts(`<head>${app}</head><body>${page}</body>`)).toEqual([
      '/_next/static/chunks/main-app.js',
      '/_next/static/chunks/app/page.js?dpl=abc',
    ]);
  });

  it('leaves out noModule scripts, which modern browsers never fetch', () => {
    const html = `${app}<script src="/_next/static/chunks/polyfills.js" noModule=""></script><script nomodule src="/_next/static/chunks/legacy.js"></script>`;

    expect(firstLoadScripts(html)).toEqual(['/_next/static/chunks/main-app.js']);
  });

  it('counts a script listed twice once', () => {
    expect(firstLoadScripts(`${app}${app}`)).toEqual(['/_next/static/chunks/main-app.js']);
  });

  it('ignores scripts outside /_next/static/', () => {
    const html = `<script src="https://www.googletagmanager.com/gtag/js?id=G-X" async></script><script src="/sw-register.js"></script>${app}`;

    expect(firstLoadScripts(html)).toEqual(['/_next/static/chunks/main-app.js']);
  });

  it('ignores inline scripts, even when their text names a chunk', () => {
    const html = `<script>self.__next_f.push([1,"src=\\"/_next/static/chunks/inline.js\\""])</script>${app}`;

    expect(firstLoadScripts(html)).toEqual(['/_next/static/chunks/main-app.js']);
  });
});
