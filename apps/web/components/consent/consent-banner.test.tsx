import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConsentBanner, ConsentBannerSpacer } from './consent-banner';

const render = (purposes: ('analytics' | 'ads')[]) =>
  renderToStaticMarkup(<ConsentBanner placement="inPage" purposes={purposes} />);

const groups = (html: string) =>
  [...html.matchAll(/role="group" aria-labelledby="([^"]+)"/g)].map(([, id]) => {
    const label = new RegExp(`id="${id}"[^>]*>([^<]+)<`).exec(html)?.[1];
    const start = html.indexOf(`aria-labelledby="${id}"`);
    const buttons = [
      ...html.slice(start).matchAll(/<button[^>]*>(?:<svg.*?<\/svg>)?([^<]+)<\/button>/g),
    ]
      .slice(0, 2)
      .map(([, text]) => text);
    return { label, buttons };
  });

describe('the Consent banner', () => {
  it('renders nothing when nothing is switched on', () => {
    expect(render([])).toBe('');
    expect(renderToStaticMarkup(<ConsentBannerSpacer purposes={[]} />)).toBe('');
  });

  it('with analytics only, is the analytics banner it has always been', () => {
    const html = render(['analytics']);
    expect(html).toContain('aria-label="Analytics cookies"');
    expect(html).toContain('Allow analytics');
    expect(html).not.toContain('Cookie choices');
    expect(html).not.toContain('ad cookies');
  });

  it('with ads only, asks about ads alone with equal Allow and No thanks', () => {
    const html = render(['ads']);
    expect(html).toContain('aria-label="Cookie choices"');
    expect(html).toContain('ad cookies so Google can show the ads that keep every game free');
    expect(html).not.toContain('analytics');
    expect(groups(html)).toEqual([{ label: 'Ads', buttons: ['Allow', 'No thanks'] }]);
  });

  it('shows the ads question only where ads wait for a yes, and analytics alone elsewhere', () => {
    const html = render(['analytics', 'ads']);
    const classOf = (name: string) => html.split(`aria-label="${name}" class="`)[1]?.split('"')[0];
    expect(classOf('Cookie choices')).toContain('html[data-consent-ask]:not([data-ads-default])');
    expect(classOf('Analytics cookies')).toContain('html[data-consent-ask][data-ads-default]');
    expect(render(['ads'])).not.toContain('Analytics cookies');
  });

  it('with analytics and ads, asks both questions separately and offers no Allow all', () => {
    const html = render(['analytics', 'ads']);
    expect(html).toContain(
      'analytics cookies to improve the site, and ad cookies so Google can show the ads that keep every game free',
    );
    expect(groups(html)).toEqual([
      { label: 'Analytics', buttons: ['Allow', 'No thanks'] },
      { label: 'Ads', buttons: ['Allow', 'No thanks'] },
    ]);
    expect(html).not.toMatch(/allow all/i);
    expect(html).toContain('href="/privacy"');
  });
});
