import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Consent } from '../../lib/consent';
import { ChoicesRightNow } from './cookie-settings-sheet';

const render = (consent: Consent, purposes: ('analytics' | 'ads')[] = ['analytics', 'ads']) =>
  renderToStaticMarkup(<ChoicesRightNow consent={consent} purposes={purposes} />)
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&#x27;', "'");

const at = '2026-12-23T10:00:00.000Z';

describe('the Right now line in Cookie settings with ads switched on', () => {
  it('names each answer and the day it was chosen', () => {
    const text = render({ analytics: 'granted', ads: 'denied', chosenAt: at });
    expect(text).toContain('Analytics on · Ads off');
    expect(text).toContain(
      'You chose “Allow” for analytics and “No thanks” for ads on December 23, 2026.',
    );
  });

  it('with ads only, speaks only of ads', () => {
    const text = render({ analytics: 'denied', ads: 'granted', chosenAt: at }, ['ads']);
    expect(text).toContain('Ads on');
    expect(text).not.toContain('Analytics');
    expect(text).toContain('You chose “Allow” for ads on December 23, 2026.');
  });

  it('says when nothing has been chosen yet', () => {
    const text = render({ analytics: 'unset', ads: 'unset' });
    expect(text).toContain('Analytics off · Ads off');
    expect(text).toContain("You haven't chosen yet.");
  });

  it('says Global Privacy Control counts as No thanks', () => {
    expect(render({ analytics: 'denied', ads: 'denied' }, ['ads'])).toContain(
      'Your browser sends Global Privacy Control, so we treat that as “No thanks”.',
    );
  });
});
