'use client';

import {
  type AnalyticsChoice,
  consentAskScript,
  stopAsking,
  writeConsent,
} from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { ga4MeasurementId } from '../../lib/ga4';
import { privacyPath } from '../../lib/legal';
import { TextLink } from '../legal/text-link';
import { Button } from '../ui/button';

export function ConsentFlag() {
  return ga4MeasurementId ? (
    <script dangerouslySetInnerHTML={{ __html: consentAskScript }} />
  ) : null;
}

const placements = {
  floating:
    'fixed inset-x-3 bottom-21 z-20 shadow-float md:right-auto md:bottom-4 md:left-[max(4vw,--spacing(4))] md:w-100',
  inPage: 'mt-4 md:[&>div]:max-w-100',
};

export const chooseAnalytics = (analytics: AnalyticsChoice) => {
  writeConsent(deviceStorage(), analytics);
  stopAsking();
};

export function ConsentBanner({ placement }: { placement: keyof typeof placements }) {
  if (!ga4MeasurementId) return null;
  const banner = (
    <section
      aria-label="Analytics cookies"
      className={`hidden rounded-lg border-line border-ink bg-panel p-3.5 text-sm font-bold [html[data-consent-ask]_&]:block ${placements[placement]}`}
    >
      <p>
        We&apos;d like to use analytics cookies to see which pages people visit and where they come
        from, so we can improve the site. <TextLink href={privacyPath}>Privacy</TextLink>
      </p>
      <div className="mt-2.5 grid grid-cols-2 gap-2 *:px-3">
        <Button variant="outline" size="sm" onClick={() => chooseAnalytics('granted')}>
          Allow analytics
        </Button>
        <Button variant="outline" size="sm" onClick={() => chooseAnalytics('denied')}>
          No thanks
        </Button>
      </div>
    </section>
  );
  if (placement === 'inPage') return banner;
  return (
    <>
      <div aria-hidden="true" className="hidden h-38 md:h-44 [html[data-consent-ask]_&]:block" />
      {banner}
    </>
  );
}
