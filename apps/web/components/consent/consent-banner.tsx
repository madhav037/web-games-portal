import { type Purpose, purposesAsked } from '../../lib/consent';
import { privacyPath } from '../../lib/legal';
import { TextLink } from '../legal/text-link';
import { ConsentChoiceButton } from './consent-choice-button';
import { ConsentQuestions } from './consent-questions';

const placements = {
  floating:
    'fixed inset-x-3 bottom-21 z-20 shadow-float md:right-auto md:bottom-4 md:left-[max(4vw,--spacing(4))] md:w-100',
  inPage: 'mt-4 md:[&>div]:max-w-100',
};

const choicesPlacements = { ...placements, inPage: 'mt-4' };

const card = 'hidden rounded-lg border-line border-ink bg-panel p-3.5 text-sm font-bold';
const whenAsked = '[html[data-consent-ask]_&]:block';
const whereAdsWaitForAYes = '[html[data-consent-ask]:not([data-ads-default])_&]:block';
const whereAdsAreOnByDefault = '[html[data-consent-ask][data-ads-default]_&]:block';

export function ConsentBanner({
  placement,
  purposes = purposesAsked,
}: {
  placement: keyof typeof placements;
  purposes?: Purpose[];
}) {
  if (purposes.length === 0) return null;
  const withAds = purposes.includes('ads');
  const withAnalytics = purposes.includes('analytics');
  // shortcut: our own question stands in for the certified consent tool in the EEA, UK and Switzerland, replace it with the Google-certified CMP the owner picks before ads serve there (ADR 0038)
  const choices = withAds && (
    <section
      aria-label="Cookie choices"
      className={`${card} ${whereAdsWaitForAYes} ${choicesPlacements[placement]}`}
    >
      <p>
        {`We'd like to use ${withAnalytics ? 'analytics cookies to improve the site, and ' : ''}ad cookies so Google can show the ads that keep every game free. `}
        <TextLink href={privacyPath}>Privacy</TextLink>
      </p>
      <ConsentQuestions purposes={purposes} />
    </section>
  );
  const analytics = withAnalytics && (
    <section
      aria-label="Analytics cookies"
      className={`${card} ${withAds ? whereAdsAreOnByDefault : whenAsked} ${placements[placement]}`}
    >
      <p>
        We&apos;d like to use analytics cookies to see which pages people visit and where they come
        from, so we can improve the site. <TextLink href={privacyPath}>Privacy</TextLink>
      </p>
      <div className="mt-2.5 grid grid-cols-2 gap-2 *:px-3">
        <ConsentChoiceButton analytics="granted">Allow analytics</ConsentChoiceButton>
        <ConsentChoiceButton analytics="denied">No thanks</ConsentChoiceButton>
      </div>
    </section>
  );
  return (
    <>
      {choices}
      {analytics}
    </>
  );
}

export function ConsentBannerSpacer({ purposes = purposesAsked }: { purposes?: Purpose[] }) {
  if (purposes.length === 0) return null;
  return (
    <div
      aria-hidden="true"
      className={`hidden ${purposes.includes('ads') ? 'h-50 md:h-52' : 'h-38 md:h-44'} ${whenAsked}`}
    />
  );
}
