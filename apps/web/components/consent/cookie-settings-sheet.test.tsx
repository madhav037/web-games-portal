import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Consent } from '../../lib/consent';
import { ChoicesRightNow } from './cookie-settings-sheet';

const render = (
  consent: Consent,
  purposes: ('analytics' | 'ads')[] = ['analytics', 'ads'],
  { adsDefault = false, privacySignal = false } = {},
) =>
  renderToStaticMarkup(
    <ChoicesRightNow
      consent={consent}
      purposes={purposes}
      adsDefault={adsDefault}
      privacySignal={privacySignal}
    />,
  )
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
    const text = render({ analytics: 'denied', ads: 'denied' }, ['ads'], { privacySignal: true });
    expect(text).toContain('Ads off');
    expect(text).toContain(
      'Your browser sends Global Privacy Control, so we treat that as “No thanks”. Opt-out request honored.',
    );
    expect(text).not.toContain("You haven't chosen yet.");
  });

  it('keeps the analytics answer beside Global Privacy Control, and never claims an ads answer', () => {
    const text = render({ analytics: 'granted', ads: 'denied', chosenAt: at }, undefined, {
      privacySignal: true,
    });
    expect(text).toContain('Analytics on · Ads off');
    expect(text).toContain('You chose “Allow” for analytics on December 23, 2026.');
    expect(text).not.toContain('“No thanks” for ads');
  });

  it('where ads are on by default, says so until the Player opts out', () => {
    const unanswered = render({ analytics: 'unset', ads: 'unset' }, ['ads'], { adsDefault: true });
    expect(unanswered).toContain('Ads on');
    expect(unanswered).toContain('Ads show here unless you say no.');

    const optedOut = render({ analytics: 'denied', ads: 'denied', chosenAt: at }, ['ads'], {
      adsDefault: true,
    });
    expect(optedOut).toContain('Ads off');
    expect(optedOut).toContain(
      'You chose “No thanks” for ads on December 23, 2026. Opt-out request honored.',
    );
  });
});
