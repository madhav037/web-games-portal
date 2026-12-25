import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PrivacyPolicy } from './privacy-policy';

const text = (withAds: boolean) =>
  renderToStaticMarkup(<PrivacyPolicy withAds={withAds} />)
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&#x27;', "'")
    .replace(/\s+/g, ' ');

describe('the privacy policy', () => {
  it('with ads switched off, has no Advertising section and keeps its date', () => {
    const policy = text(false);
    expect(policy).not.toContain('Advertising');
    expect(policy).not.toContain('AdSense');
    expect(policy).toContain('We set no advertising cookies.');
    expect(policy).toContain('Last updated December 20, 2026');
    expect(policy).toContain("We don't sell or share your personal information.");
    expect(policy).toContain(
      "We don't sell or share personal information, and we won't treat you differently for asking.",
    );
    expect(policy).not.toContain('Do Not Sell or Share');
  });

  it('with ads switched on, adds the Advertising section and moves its date', () => {
    const policy = text(true);
    expect(policy).toContain('Last updated December 25, 2026');
    expect(policy).not.toContain('We set no advertising cookies.');
    expect(policy).not.toContain("We don't sell or share");
    expect(policy).toContain('opt out at any time with “Do Not Sell or Share');
    const advertising = policy.slice(policy.lastIndexOf(' Advertising '));
    expect(advertising).toContain(
      "In the European Economic Area, the UK and Switzerland , and wherever we can't tell the country, ads show only after you choose “Allow” for ads",
    );
    expect(advertising).toContain('Everywhere else, the US included , ads show unless you opt out');
    expect(advertising).toContain('Every ad we ask for is non-personalised');
    expect(advertising).toContain('Google receives');
    expect(advertising).toContain("on Google's own domains");
    expect(advertising).toContain('Cookie settings');
    expect(advertising).toContain('stays until the page next loads in full');
  });

  it('with ads switched on, links Google’s own policies', () => {
    const html = renderToStaticMarkup(<PrivacyPolicy withAds />);
    expect(html).toContain('href="https://policies.google.com/technologies/partner-sites"');
    expect(html).toContain('href="https://policies.google.com/technologies/ads"');
  });
});
