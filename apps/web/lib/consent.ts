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
const adsSwitchedOn = Boolean(adsenseClient);

export const askedPurposes = (switchedOn: Record<Purpose, boolean>): Purpose[] =>
  (['analytics', 'ads'] as const).filter((purpose) => switchedOn[purpose]);

export const purposesAsked = askedPurposes({
  analytics: Boolean(ga4MeasurementId),
  ads: adsSwitchedOn,
});
export const askForConsent = purposesAsked.length > 0;
const consentVersion = (withAds: boolean) => (withAds ? 2 : 1);
const askAttribute = 'data-consent-ask';
const askedAttribute = 'data-consent-asked';
const adsAllowedAttribute = 'data-ads-allowed';

const isChoice = (value: unknown): value is AnalyticsChoice =>
  value === 'granted' || value === 'denied';

const expiresAt = (chosenAt: string) => {
  const expiry = new Date(chosenAt);
  expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
  return expiry;
};

const sendsPrivacySignal = () =>
  typeof navigator !== 'undefined' &&
  'globalPrivacyControl' in navigator &&
  navigator.globalPrivacyControl === true;

function readStoredChoice(
  storage: Storage | undefined,
  now: Date,
  withAds: boolean,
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
      typeof record.at === 'string' &&
      expiresAt(record.at) > now
    ) {
      if (!withAds) return { analytics: record.analytics, chosenAt: record.at };
      if ('ads' in record && isChoice(record.ads)) {
        return { analytics: record.analytics, ads: record.ads, chosenAt: record.at };
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function readConsent(
  storage: Storage | undefined,
  { now = new Date(), privacySignal = sendsPrivacySignal(), withAds = adsSwitchedOn } = {},
): Consent {
  const stored = readStoredChoice(storage, now, withAds);
  if (stored) return stored;
  const unanswered = privacySignal ? 'denied' : 'unset';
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
    root = typeof document === 'undefined' ? undefined : document.documentElement,
  }: {
    withAds?: boolean;
    root?: Pick<Element, 'toggleAttribute'>;
  } = {},
): void {
  const changed = typeof choice === 'string' ? { analytics: choice } : choice;
  const before = readStoredChoice(storage, now, withAds);
  const analytics = changed.analytics ?? answered(before?.analytics);
  const ads = changed.ads ?? answered(before?.ads);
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
  if (withAds) root?.toggleAttribute(adsAllowedAttribute, ads === 'granted');
  target.dispatchEvent(new Event(consentChangeEvent));
}

export const consentFlagScript = (withAds: boolean) =>
  `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(consentKey)})||"null"),d=new Date(c&&c.at);d.setUTCFullYear(d.getUTCFullYear()+1);if(!c||c.v!==${consentVersion(withAds)}||(c.analytics!=="granted"&&c.analytics!=="denied")${withAds ? '||(c.ads!=="granted"&&c.ads!=="denied")' : ''}||typeof c.at!=="string"||!(d>new Date()))throw 0${withAds ? `;if(c.ads==="granted")document.documentElement.setAttribute(${JSON.stringify(adsAllowedAttribute)},"")` : ''}}catch(e){if(navigator.globalPrivacyControl!==true)document.documentElement.setAttribute(${JSON.stringify(askAttribute)},"")}`;

export const consentAskScript = consentFlagScript(adsSwitchedOn);

export function stopAsking(): void {
  const root = document.documentElement;
  if (root.hasAttribute(askAttribute)) root.setAttribute(askedAttribute, '');
  root.removeAttribute(askAttribute);
}

export const consentAskedOnThisPage = (): boolean =>
  document.documentElement.hasAttribute(askAttribute) ||
  document.documentElement.hasAttribute(askedAttribute);
