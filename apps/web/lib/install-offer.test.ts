import { describe, expect, it } from 'vitest';
import { installOffer, installScript, markInstallOffered, visitsKey } from './install-offer';
import { memoryStorage } from './memory-storage';

const chrome = {
  standalone: false,
  consentAsked: false,
  promptReady: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
const iphoneSafari = {
  standalone: false,
  consentAsked: false,
  promptReady: false,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
};
const iphoneChrome = {
  ...iphoneSafari,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
};
const iphoneInstagram = {
  ...iphoneSafari,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_US; en; scale=3.00; 1179x2556; 662151224)',
};
const iphoneGoogleApp = {
  ...iphoneSafari,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/343.0.695551749 Mobile/15E148 Safari/604.1',
};
const desktopFirefox = {
  standalone: false,
  consentAsked: false,
  promptReady: false,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

const secondVisit = () => memoryStorage({ visits: '2' });

describe('when to offer the install', () => {
  it('waits for a second visit', () => {
    expect(installOffer(memoryStorage({ visits: '1' }), chrome)).toBeNull();
    expect(installOffer(memoryStorage(), chrome)).toBeNull();
  });

  it('offers the browser prompt on a second visit once the browser has one ready', () => {
    expect(installOffer(secondVisit(), chrome)).toBe('prompt');
    expect(installOffer(secondVisit(), { ...chrome, promptReady: false })).toBeNull();
  });

  it('offers only once, whatever the player did with it', () => {
    const storage = secondVisit();

    markInstallOffered(storage);

    expect(installOffer(storage, chrome)).toBeNull();
  });

  it('stays away when the site already runs as an installed app', () => {
    expect(installOffer(secondVisit(), { ...chrome, standalone: true })).toBeNull();
    expect(installOffer(secondVisit(), { ...iphoneSafari, standalone: true })).toBeNull();
  });

  it('gives iPhone Safari the Add to Home Screen hint instead of a button', () => {
    expect(installOffer(secondVisit(), iphoneSafari)).toBe('hint');
  });

  it('offers nothing where the browser has no prompt and no known way to add the site', () => {
    expect(installOffer(secondVisit(), iphoneChrome)).toBeNull();
    expect(installOffer(secondVisit(), iphoneInstagram)).toBeNull();
    expect(installOffer(secondVisit(), iphoneGoogleApp)).toBeNull();
    expect(installOffer(secondVisit(), desktopFirefox)).toBeNull();
  });

  it('waits for a page view on which the Consent banner was not shown', () => {
    expect(installOffer(secondVisit(), { ...chrome, consentAsked: true })).toBeNull();
    expect(installOffer(secondVisit(), { ...iphoneSafari, consentAsked: true })).toBeNull();
    const storage = secondVisit();
    installOffer(storage, { ...chrome, consentAsked: true });
    expect(installOffer(storage, chrome)).toBe('prompt');
  });

  it('offers nothing when this browser keeps no storage', () => {
    const blocked = {
      ...secondVisit(),
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    };

    expect(installOffer(blocked, chrome)).toBeNull();
    expect(installOffer(undefined, chrome)).toBeNull();
  });
});

type Listener = (event: Event) => void;

function loadPage(session: Storage, device: Storage) {
  const page: { installPrompt?: Event; listeners: Map<string, Listener> } = {
    listeners: new Map(),
  };
  const run = new Function(
    'window',
    'sessionStorage',
    'localStorage',
    'addEventListener',
    installScript,
  );
  run(page, session, device, (type: string, listener: Listener) =>
    page.listeners.set(type, listener),
  );
  return page;
}

function parsePage(session: Storage, device: Storage) {
  const page = loadPage(session, device);
  page.listeners.get('DOMContentLoaded')?.(new Event('DOMContentLoaded'));
  return page;
}

describe('the install script on every page', () => {
  it('counts one visit per browser session', () => {
    const device = memoryStorage();
    const firstSession = memoryStorage();

    parsePage(firstSession, device);
    parsePage(firstSession, device);
    expect(device.getItem(visitsKey)).toBe('1');

    parsePage(memoryStorage(), device);
    expect(device.getItem(visitsKey)).toBe('2');
  });

  it('leaves storage alone until the HTML is parsed, so the first paint does not wait for it', () => {
    const device = memoryStorage();
    const session = memoryStorage();

    loadPage(session, device);

    expect(session.length).toBe(0);
    expect(device.length).toBe(0);
  });

  it('holds back the browser’s own install prompt and keeps it for later', () => {
    const page = loadPage(memoryStorage(), memoryStorage());
    const prompt = new Event('beforeinstallprompt', { cancelable: true });

    page.listeners.get('beforeinstallprompt')?.(prompt);

    expect(prompt.defaultPrevented).toBe(true);
    expect(page.installPrompt).toBe(prompt);
  });

  it('still keeps the prompt when this browser keeps no storage', () => {
    const blocked = {
      ...memoryStorage(),
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    };

    expect(() => parsePage(blocked, blocked)).not.toThrow();
    expect(parsePage(blocked, blocked).listeners.has('beforeinstallprompt')).toBe(true);
  });
});
