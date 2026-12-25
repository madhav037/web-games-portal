import { adsenseClient } from './adsense-client';
import { ga4MeasurementId } from './ga4';

export type AnalyticsChoice = 'granted' | 'denied';

export type Purpose = 'analytics' | 'ads';

export type Purposes = Record<Purpose, AnalyticsChoice>;

export type Consent = {
  analytics: AnalyticsChoice | 'unset';
  ads?: AnalyticsChoice | 'unset';
  chosenAt?: string;
};

export const consentKey = 'consent';
export const consentChangeEvent = 'consentchange';
export const adsSwitchedOn = Boolean(adsenseClient);

export const askedPurposes = (switchedOn: Record<Purpose, boolean>): Purpose[] =>
  (['analytics', 'ads'] as const).filter((purpose) => switchedOn[purpose]);

export const purposesAsked = askedPurposes({
  analytics: Boolean(ga4MeasurementId),
  ads: adsSwitchedOn,
});
export const askForConsent = purposesAsked.length > 0;
export const consentVersion = (withAds: boolean) => (withAds ? 2 : 1);
export const askAttribute = 'data-consent-ask';
const askedAttribute = 'data-consent-asked';
export const adsAllowedAttribute = 'data-ads-allowed';
export const adsDefaultAttribute = 'data-ads-default';
const adsGuessWrongAttribute = 'data-ads-guess-wrong';

const isChoice = (value: unknown): value is AnalyticsChoice =>
  value === 'granted' || value === 'denied';

const expiresAt = (chosenAt: string) => {
  const expiry = new Date(chosenAt);
  expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
  return expiry;
};

export const adsOnByDefault = () =>
  typeof document !== 'undefined' &&
  document.documentElement.matches(`[${adsDefaultAttribute}]:not([${adsGuessWrongAttribute}])`);

export const dropAdsDefault = () =>
  document.documentElement.setAttribute(adsGuessWrongAttribute, '');

export const adsAllowed = (ads: Consent['ads'], adsDefault = adsOnByDefault()): boolean =>
  ads === 'granted' || (adsDefault && ads !== 'denied');

export const sendsPrivacySignal = () =>
  typeof navigator !== 'undefined' &&
  'globalPrivacyControl' in navigator &&
  navigator.globalPrivacyControl === true;

function readStoredChoice(
  storage: Storage | undefined,
  now: Date,
  withAds: boolean,
  adsDefault: boolean,
): Consent | undefined {
  try {
    const record: unknown = JSON.parse(storage?.getItem(consentKey) ?? 'null');
    if (
      typeof record === 'object' &&
      record !== null &&
      'v' in record &&
      record.v === consentVersion(withAds) &&
      'analytics' in record &&
      isChoice(record.analytics) &&
      'at' in record &&
      typeof record.at === 'string'
    ) {
      const expiry = expiresAt(record.at);
      const fresh = expiry > now;
      if (!withAds) return fresh ? { analytics: record.analytics, chosenAt: record.at } : undefined;
      const ads = 'ads' in record ? record.ads : 'unset';
      if (fresh && (ads === 'unset' || isChoice(ads))) {
        return { analytics: record.analytics, ads, chosenAt: record.at };
      }
      if (adsDefault && ads === 'denied' && expiry <= now) {
        return { analytics: 'unset', ads, chosenAt: record.at };
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function readConsent(
  storage: Storage | undefined,
  {
    now = new Date(),
    privacySignal = sendsPrivacySignal(),
    withAds = adsSwitchedOn,
    adsDefault = adsOnByDefault(),
  } = {},
): Consent {
  const stored = readStoredChoice(storage, now, withAds, adsDefault);
  const unanswered = privacySignal ? 'denied' : 'unset';
  if (stored) {
    if (stored.analytics === 'unset') stored.analytics = unanswered;
    return withAds && privacySignal ? { ...stored, ads: 'denied' } : stored;
  }
  return withAds ? { analytics: unanswered, ads: unanswered } : { analytics: unanswered };
}

const answered = (choice: AnalyticsChoice | 'unset' | undefined): AnalyticsChoice =>
  choice === 'granted' ? 'granted' : 'denied';

export function writeConsent(
  storage: Storage | undefined,
  choice: AnalyticsChoice | Partial<Purposes>,
  target: EventTarget = window,
  now = new Date(),
  {
    withAds = adsSwitchedOn,
    adsDefault = adsOnByDefault(),
    privacySignal = sendsPrivacySignal(),
    root = typeof document === 'undefined' ? undefined : document.documentElement,
  }: {
    withAds?: boolean;
    adsDefault?: boolean;
    privacySignal?: boolean;
    root?: Pick<Element, 'toggleAttribute'>;
  } = {},
): void {
  const changed = typeof choice === 'string' ? { analytics: choice } : choice;
  const before = readStoredChoice(storage, now, withAds, adsDefault);
  const analytics = changed.analytics ?? answered(before?.analytics);
  const ads = changed.ads ?? (before?.ads === 'unset' ? undefined : before?.ads);
  try {
    storage?.setItem(
      consentKey,
      JSON.stringify(
        withAds
          ? { v: consentVersion(true), analytics, ads, at: now.toISOString() }
          : { v: consentVersion(false), analytics, at: now.toISOString() },
      ),
    );
  } catch (error) {
    console.warn('This browser would not remember the Consent choice', error);
  }
  if (withAds) {
    root?.toggleAttribute(adsAllowedAttribute, !privacySignal && adsAllowed(ads, adsDefault));
  }
  target.dispatchEvent(new Event(consentChangeEvent));
}

export function stopAsking(): void {
  const root = document.documentElement;
  if (root.hasAttribute(askAttribute)) root.setAttribute(askedAttribute, '');
  root.removeAttribute(askAttribute);
}

export const consentAskedOnThisPage = (): boolean =>
  document.documentElement.hasAttribute(askAttribute) ||
  document.documentElement.hasAttribute(askedAttribute);
