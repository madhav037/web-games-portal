'use client';

import { useState } from 'react';
import {
  adsAllowed,
  adsOnByDefault,
  type AnalyticsChoice,
  type Consent,
  type Purpose,
  purposesAsked,
  readConsent,
  sendsPrivacySignal,
  stopAsking,
  writeConsent,
} from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { privacyPath } from '../../lib/legal';
import { TextLink } from '../legal/text-link';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { chooseAnalytics } from './consent-choice-button';
import { answerLabels, ConsentGrid, purposeNames } from './consent-questions';

const chosenDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' });

const privacySignalReason =
  'Your browser sends Global Privacy Control, so we treat that as “No thanks”.';

const choices: { analytics: AnalyticsChoice; label: string }[] = [
  { analytics: 'granted', label: 'Allow analytics' },
  { analytics: 'denied', label: 'No thanks' },
];

function RightNowLine({ state, reason }: { state: string; reason: string }) {
  return (
    <p aria-live="polite" className="mt-2.5 rounded-md bg-skeleton px-3.5 py-2.5 text-sm font-bold">
      Right now: <b className="font-display text-base">{state}</b>
      <br />
      {reason}
    </p>
  );
}

function RightNow({ consent: { analytics, chosenAt } }: { consent: Consent }) {
  const label = choices.find((choice) => choice.analytics === analytics)?.label;
  const reason =
    chosenAt && label
      ? `You chose “${label}” on ${chosenDate.format(new Date(chosenAt))}.`
      : analytics === 'denied'
        ? privacySignalReason
        : "You haven't chosen yet.";
  return (
    <RightNowLine
      state={analytics === 'granted' ? 'Analytics on' : 'Analytics off'}
      reason={reason}
    />
  );
}

const optOutHonored = 'Opt-out request honored.';

export function ChoicesRightNow({
  consent,
  purposes,
  adsDefault = adsOnByDefault(),
  privacySignal = sendsPrivacySignal(),
}: {
  consent: Consent;
  purposes: Purpose[];
  adsDefault?: boolean;
  privacySignal?: boolean;
}) {
  const isOn = (purpose: Purpose) =>
    purpose === 'ads' ? adsAllowed(consent.ads, adsDefault) : consent[purpose] === 'granted';
  const chosen = purposes.flatMap((purpose) => {
    const choice = consent[purpose];
    return !choice || choice === 'unset' || (privacySignal && purpose === 'ads')
      ? []
      : [`“${answerLabels[choice]}” for ${purposeNames[purpose].toLowerCase()}`];
  });
  const reasons = [
    consent.chosenAt && chosen.length > 0
      ? `You chose ${chosen.join(' and ')} on ${chosenDate.format(new Date(consent.chosenAt))}.`
      : !privacySignal && "You haven't chosen yet.",
    privacySignal && privacySignalReason,
    adsDefault && consent.ads === 'unset' && 'Ads show here unless you say no.',
    (privacySignal || adsDefault) && consent.ads === 'denied' && optOutHonored,
  ];
  return (
    <RightNowLine
      state={purposes
        .map((purpose) => `${purposeNames[purpose]} ${isOn(purpose) ? 'on' : 'off'}`)
        .join(' · ')}
      reason={reasons.filter(Boolean).join(' ')}
    />
  );
}

function AnalyticsSettings() {
  const [consent, setConsent] = useState(() => readConsent(deviceStorage()));

  const choose = (analytics: AnalyticsChoice) => {
    chooseAnalytics(analytics);
    setConsent({ analytics, chosenAt: new Date().toISOString() });
  };

  return (
    <>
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
    </>
  );
}

function ChoicesSettings({ purposes }: { purposes: Purpose[] }) {
  const [consent, setConsent] = useState(() => readConsent(deviceStorage()));

  const choose = (purpose: Purpose, choice: AnalyticsChoice) => {
    writeConsent(deviceStorage(), { [purpose]: choice });
    stopAsking();
    setConsent(readConsent(deviceStorage()));
  };

  return (
    <>
      <p className="mt-2 text-sm text-soft">
        {purposes.includes('analytics')
          ? 'We ask about two kinds of cookie: analytics, to see which pages people visit so we can improve the site, and ads, so Google can show the ads that keep every game free.'
          : 'We ask about one kind of cookie: ads. Ad cookies let Google show and measure the ads on the home page and Game pages.'}{' '}
        Saying no to ads removes the ad spaces at once, and opts you out of the sale or sharing of
        your personal information. Every game plays the same either way.
      </p>
      <ChoicesRightNow consent={consent} purposes={purposes} />
      <ConsentGrid
        purposes={purposes}
        pressed={consent}
        adsLockedOff={sendsPrivacySignal()}
        onChoose={choose}
      />
    </>
  );
}

export function CookieSettingsSheet({
  onClose,
  purposes = purposesAsked,
}: {
  onClose: () => void;
  purposes?: Purpose[];
}) {
  return (
    <Sheet titleId="cookie-settings-title" title="Cookie settings" onClose={onClose}>
      {purposes.includes('ads') ? <ChoicesSettings purposes={purposes} /> : <AnalyticsSettings />}
      <p className="mt-3 text-sm">
        <TextLink href={privacyPath}>Read the privacy policy</TextLink>
      </p>
    </Sheet>
  );
}
