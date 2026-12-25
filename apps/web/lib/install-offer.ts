import { consentAskedOnThisPage } from './consent';

export const visitsKey = 'visits';
const visitCountedKey = JSON.stringify('visit-counted');
const installOfferedKey = 'install-offered';

export const installScript = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installPrompt=e});addEventListener("DOMContentLoaded",function(){try{if(!sessionStorage.getItem(${visitCountedKey})){sessionStorage.setItem(${visitCountedKey},"1");localStorage.setItem(${JSON.stringify(visitsKey)},String((Number(localStorage.getItem(${JSON.stringify(visitsKey)}))||0)+1))}}catch(e){}});`;

export type InstallOfferKind = 'prompt' | 'hint';

export type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

type Browser = {
  standalone: boolean;
  consentAsked: boolean;
  promptReady: boolean;
  userAgent: string;
};

function isIphoneSafari(userAgent: string): boolean {
  return (
    /iPhone|iPod/.test(userAgent) &&
    /Safari\//.test(userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Ddg\//.test(userAgent)
  );
}

export function installOffer(
  storage: Storage | undefined,
  browser: Browser,
): InstallOfferKind | null {
  try {
    const secondVisit = Number(storage?.getItem(visitsKey)) >= 2;
    if (
      !secondVisit ||
      storage?.getItem(installOfferedKey) ||
      browser.standalone ||
      browser.consentAsked
    ) {
      return null;
    }
  } catch {
    return null;
  }
  if (browser.promptReady) return 'prompt';
  return isIphoneSafari(browser.userAgent) ? 'hint' : null;
}

export function markInstallOffered(storage: Storage | undefined): void {
  try {
    storage?.setItem(installOfferedKey, '1');
  } catch (error) {
    console.warn('This browser would not remember the install offer', error);
  }
}

type InstallWindow = Window & { installPrompt?: InstallPromptEvent };

export function installPrompt(): InstallPromptEvent | undefined {
  return (window as InstallWindow).installPrompt;
}

export function clearInstallPrompt(): void {
  delete (window as InstallWindow).installPrompt;
}

export function browserInstallState(): Browser {
  return {
    standalone:
      matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && navigator.standalone === true),
    consentAsked: consentAskedOnThisPage(),
    promptReady: installPrompt() !== undefined,
    userAgent: navigator.userAgent,
  };
}
