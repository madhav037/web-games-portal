'use client';

import { useState } from 'react';
import { type AnalyticsChoice, type Consent, readConsent } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { privacyPath } from '../../lib/legal';
import { TextLink } from '../legal/text-link';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { chooseAnalytics } from './consent-banner';

const chosenDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' });

const choices: { analytics: AnalyticsChoice; label: string }[] = [
  { analytics: 'granted', label: 'Allow analytics' },
  { analytics: 'denied', label: 'No thanks' },
];

function RightNow({ consent: { analytics, chosenAt } }: { consent: Consent }) {
  const label = choices.find((choice) => choice.analytics === analytics)?.label;
  const reason =
    chosenAt && label
      ? `You chose “${label}” on ${chosenDate.format(new Date(chosenAt))}.`
      : analytics === 'denied'
        ? 'Your browser sends Global Privacy Control, so we treat that as “No thanks”.'
        : "You haven't chosen yet.";
  return (
    <p aria-live="polite" className="mt-2.5 rounded-md bg-skeleton px-3.5 py-2.5 text-sm font-bold">
      Right now:{' '}
      <b className="font-display text-base">
        {analytics === 'granted' ? 'Analytics on' : 'Analytics off'}
      </b>
      <br />
      {reason}
    </p>
  );
}

function CookieSettingsSheet({ onClose }: { onClose: () => void }) {
  const [consent, setConsent] = useState(() => readConsent(deviceStorage()));

  const choose = (analytics: AnalyticsChoice) => {
    chooseAnalytics(analytics);
    setConsent({ analytics, chosenAt: new Date().toISOString() });
  };

  return (
    <Sheet titleId="cookie-settings-title" title="Cookie settings" onClose={onClose}>
      <p className="mt-2 text-sm text-soft">
        We ask about one kind of cookie: analytics. Analytics cookies let us see which pages people
        visit and where they come from, so we can improve the site. Every game plays the same either
        way.
      </p>
      <RightNow consent={consent} />
      <div role="group" aria-label="Analytics cookies" className="mt-3 grid grid-cols-2 gap-2">
        {choices.map(({ analytics, label }) => (
          <Button
            key={analytics}
            variant="outline"
            size="sm"
            aria-pressed={consent.analytics === analytics}
            onClick={() => choose(analytics)}
          >
            {consent.analytics === analytics && <Icon name="check" size={18} />}
            {label}
          </Button>
        ))}
      </div>
      <p className="mt-3 text-sm">
        <TextLink href={privacyPath}>Read the privacy policy</TextLink>
      </p>
    </Sheet>
  );
}

export function CookieSettingsButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Cookie settings
      </button>
      {open && <CookieSettingsSheet onClose={() => setOpen(false)} />}
    </>
  );
}
