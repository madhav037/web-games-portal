export type AnalyticsChoice = 'granted' | 'denied';

export type Consent = { analytics: AnalyticsChoice | 'unset' };

export const consentKey = 'consent';
export const consentChangeEvent = 'consentchange';
const consentVersion = 1;
const askAttribute = 'data-consent-ask';

const isChoice = (value: unknown): value is AnalyticsChoice =>
  value === 'granted' || value === 'denied';

export function readConsent(storage: Storage | undefined): Consent {
  try {
    const record: unknown = JSON.parse(storage?.getItem(consentKey) ?? 'null');
    if (
      typeof record === 'object' &&
      record !== null &&
      'v' in record &&
      record.v === consentVersion &&
      'analytics' in record &&
      isChoice(record.analytics)
    ) {
      return { analytics: record.analytics };
    }
  } catch {
    return { analytics: 'unset' };
  }
  return { analytics: 'unset' };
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

export const consentAskScript = `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(consentKey)})||"null");if(!c||c.v!==${consentVersion}||(c.analytics!=="granted"&&c.analytics!=="denied"))throw 0}catch(e){document.documentElement.setAttribute(${JSON.stringify(askAttribute)},"")}`;

export function stopAsking(): void {
  document.documentElement.removeAttribute(askAttribute);
}
