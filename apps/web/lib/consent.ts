export type AnalyticsChoice = 'granted' | 'denied';

export type Consent = { analytics: AnalyticsChoice | 'unset'; chosenAt?: string };

export const consentKey = 'consent';
export const consentChangeEvent = 'consentchange';
const consentVersion = 1;
const askAttribute = 'data-consent-ask';
const askedAttribute = 'data-consent-asked';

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

function readStoredChoice(storage: Storage | undefined, now: Date): Consent | undefined {
  try {
    const record: unknown = JSON.parse(storage?.getItem(consentKey) ?? 'null');
    if (
      typeof record === 'object' &&
      record !== null &&
      'v' in record &&
      record.v === consentVersion &&
      'analytics' in record &&
      isChoice(record.analytics) &&
      'at' in record &&
      typeof record.at === 'string' &&
      expiresAt(record.at) > now
    ) {
      return { analytics: record.analytics, chosenAt: record.at };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function readConsent(
  storage: Storage | undefined,
  { now = new Date(), privacySignal = sendsPrivacySignal() } = {},
): Consent {
  return readStoredChoice(storage, now) ?? { analytics: privacySignal ? 'denied' : 'unset' };
}

export function writeConsent(
  storage: Storage | undefined,
  analytics: AnalyticsChoice,
  target: EventTarget = window,
  now = new Date(),
): void {
  try {
    storage?.setItem(
      consentKey,
      JSON.stringify({ v: consentVersion, analytics, at: now.toISOString() }),
    );
  } catch (error) {
    console.warn('This browser would not remember the Consent choice', error);
  }
  target.dispatchEvent(new Event(consentChangeEvent));
}

export const consentAskScript = `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(consentKey)})||"null"),d=new Date(c&&c.at);d.setUTCFullYear(d.getUTCFullYear()+1);if(!c||c.v!==${consentVersion}||(c.analytics!=="granted"&&c.analytics!=="denied")||typeof c.at!=="string"||!(d>new Date()))throw 0}catch(e){if(navigator.globalPrivacyControl!==true)document.documentElement.setAttribute(${JSON.stringify(askAttribute)},"")}`;

export function stopAsking(): void {
  const root = document.documentElement;
  if (root.hasAttribute(askAttribute)) root.setAttribute(askedAttribute, '');
  root.removeAttribute(askAttribute);
}

export const consentAskedOnThisPage = (): boolean =>
  document.documentElement.hasAttribute(askAttribute) ||
  document.documentElement.hasAttribute(askedAttribute);
