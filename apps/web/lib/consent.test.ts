import { describe, expect, it, vi } from 'vitest';
import {
  adsAllowed,
  askedPurposes,
  consentChangeEvent,
  consentKey,
  readConsent,
  writeConsent,
} from './consent';
import { consentAskScript, consentFlagScript } from './consent-flag';
import { memoryStorage } from './memory-storage';

const throwingStorage = (): Storage => {
  const fail = () => {
    throw new Error('storage is blocked');
  };
  return { ...memoryStorage(), getItem: fail, setItem: fail, removeItem: fail };
};

const record = (analytics: string, at: string, v = 1) => JSON.stringify({ v, analytics, at });

const askedBefore = (
  stored: string | null,
  { storage, privacySignal }: { storage?: Storage; privacySignal?: boolean } = {},
): boolean => {
  const root = { attributes: new Set<string>() };
  const document = {
    documentElement: { setAttribute: (name: string) => root.attributes.add(name) },
  };
  const localStorage = storage ?? memoryStorage(stored === null ? {} : { [consentKey]: stored });
  const navigator = privacySignal === undefined ? {} : { globalPrivacyControl: privacySignal };
  new Function('document', 'localStorage', 'navigator', consentAskScript)(
    document,
    localStorage,
    navigator,
  );
  return root.attributes.has('data-consent-ask');
};

describe('the Consent choice', () => {
  it('reads unset when nothing is stored', () => {
    expect(readConsent(memoryStorage())).toEqual({ analytics: 'unset' });
    expect(readConsent(undefined)).toEqual({ analytics: 'unset' });
  });

  it('reads back what was written, stored with its version and date', () => {
    for (const analytics of ['granted', 'denied'] as const) {
      const storage = memoryStorage();
      writeConsent(storage, analytics, new EventTarget(), new Date('2026-12-11T09:30:00Z'));
      expect(readConsent(storage, { now: new Date('2026-12-12T00:00:00Z') })).toEqual({
        analytics,
        chosenAt: '2026-12-11T09:30:00.000Z',
      });
      expect(JSON.parse(storage.getItem(consentKey) ?? '')).toEqual({
        v: 1,
        analytics,
        at: '2026-12-11T09:30:00.000Z',
      });
    }
  });

  it('fires consentchange with the new choice after storing it', () => {
    const storage = memoryStorage();
    const target = new EventTarget();
    const heard = vi.fn((event: Event) => {
      expect(readConsent(storage).analytics).toBe('granted');
      return event;
    });
    target.addEventListener(consentChangeEvent, heard);

    writeConsent(storage, 'granted', target);

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('reads unset from storage that throws, and a write neither throws nor stays silent', () => {
    const target = new EventTarget();
    const heard = vi.fn();
    target.addEventListener(consentChangeEvent, heard);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(readConsent(throwingStorage())).toEqual({ analytics: 'unset' });
    expect(() => writeConsent(throwingStorage(), 'denied', target)).not.toThrow();
    expect(heard).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('reads unset from a record it does not understand', () => {
    for (const stored of [
      'not json',
      'null',
      '"granted"',
      JSON.stringify({ v: 2, analytics: 'granted', at: '2026-12-11T00:00:00Z' }),
      JSON.stringify({ v: 1, analytics: 'maybe', at: '2026-12-11T00:00:00Z' }),
    ]) {
      expect(readConsent(memoryStorage({ [consentKey]: stored })), stored).toEqual({
        analytics: 'unset',
      });
    }
  });
});

describe('how long a Consent choice lasts', () => {
  const madeAt = '2025-12-11T09:30:00.000Z';
  const stored = (analytics: string) => memoryStorage({ [consentKey]: record(analytics, madeAt) });

  it('keeps a choice for 12 months, then reads unset so the banner asks again', () => {
    for (const analytics of ['granted', 'denied'] as const) {
      expect(readConsent(stored(analytics), { now: new Date('2026-12-11T09:29:59Z') })).toEqual({
        analytics,
        chosenAt: madeAt,
      });
      expect(readConsent(stored(analytics), { now: new Date('2026-12-11T09:30:00Z') })).toEqual({
        analytics: 'unset',
      });
    }
  });

  it('reads unset when the record carries no date it can read', () => {
    for (const at of ['', 'yesterday']) {
      expect(readConsent(memoryStorage({ [consentKey]: record('granted', at) }))).toEqual({
        analytics: 'unset',
      });
    }
    expect(
      readConsent(memoryStorage({ [consentKey]: JSON.stringify({ v: 1, analytics: 'granted' }) })),
    ).toEqual({ analytics: 'unset' });
  });
});

describe('Global Privacy Control', () => {
  const now = new Date('2026-12-11T12:00:00Z');

  it('reads denied when nothing is stored and the browser sends the signal', () => {
    expect(readConsent(memoryStorage(), { privacySignal: true })).toEqual({ analytics: 'denied' });
    expect(readConsent(memoryStorage(), { privacySignal: false })).toEqual({ analytics: 'unset' });
  });

  it('reads denied when the stored choice has expired or has another version', () => {
    for (const stored of [
      record('granted', '2025-01-01T00:00:00.000Z'),
      record('granted', '2026-12-01T00:00:00.000Z', 2),
    ]) {
      expect(
        readConsent(memoryStorage({ [consentKey]: stored }), { now, privacySignal: true }),
      ).toEqual({ analytics: 'denied' });
    }
  });

  it('gives way to a stored choice of Allow analytics', () => {
    const storage = memoryStorage();
    writeConsent(storage, 'granted', new EventTarget(), new Date('2026-12-10T12:00:00Z'));
    expect(readConsent(storage, { now, privacySignal: true })).toEqual({
      analytics: 'granted',
      chosenAt: '2026-12-10T12:00:00.000Z',
    });
  });

  it('reads denied from storage that throws', () => {
    expect(readConsent(throwingStorage(), { privacySignal: true })).toEqual({
      analytics: 'denied',
    });
  });
});

describe('the flag script that shows the Consent banner before first paint', () => {
  it('asks exactly when the choice reads unset', () => {
    for (const stored of [
      null,
      'not json',
      'null',
      JSON.stringify({ v: 2, analytics: 'granted', at: '2026-12-11T00:00:00Z' }),
      JSON.stringify({ v: 1, analytics: 'maybe', at: '2026-12-11T00:00:00Z' }),
      JSON.stringify({ v: 1, analytics: 'granted', at: '2026-12-11T00:00:00Z' }),
      JSON.stringify({ v: 1, analytics: 'denied', at: '2026-12-11T00:00:00Z' }),
    ]) {
      const storage = memoryStorage(stored === null ? {} : { [consentKey]: stored });
      expect(askedBefore(stored), String(stored)).toBe(readConsent(storage).analytics === 'unset');
    }
  });

  it('asks when storage throws', () => {
    expect(askedBefore(null, { storage: throwingStorage() })).toBe(true);
  });

  it('asks again once a choice is 12 months old, matching readConsent', () => {
    const now = Date.now();
    const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
    for (const at of [daysAgo(1), daysAgo(364), daysAgo(367), 'yesterday']) {
      const stored = record('denied', at);
      expect(askedBefore(stored), at).toBe(
        readConsent(memoryStorage({ [consentKey]: stored })).analytics === 'unset',
      );
    }
    expect(askedBefore(record('denied', daysAgo(367)))).toBe(true);
  });

  it('does not ask a browser that sends Global Privacy Control, matching readConsent', () => {
    const expired = record('granted', '2020-01-01T00:00:00.000Z');
    for (const stored of [null, expired, record('granted', new Date().toISOString())]) {
      expect(askedBefore(stored, { privacySignal: true }), String(stored)).toBe(false);
    }
    expect(askedBefore(null, { privacySignal: false })).toBe(true);
    expect(askedBefore(null, { storage: throwingStorage(), privacySignal: true })).toBe(false);
  });
});

const fakeRoot = () => {
  const flags = new Set<string>();
  const root = {
    toggleAttribute: (name: string, on?: boolean) => {
      if (on) flags.add(name);
      else flags.delete(name);
      return Boolean(on);
    },
  };
  return { flags, root };
};

describe('the Consent choice with ad spaces switched on', () => {
  const now = new Date('2026-12-11T12:00:00Z');
  const withAds = true;
  const both = (analytics: string, ads: string, at = '2026-12-10T12:00:00.000Z') =>
    memoryStorage({ [consentKey]: JSON.stringify({ v: 2, analytics, ads, at }) });

  it('reads a version 1 record as unset for both purposes', () => {
    const storage = memoryStorage({ [consentKey]: record('granted', '2026-12-10T12:00:00.000Z') });
    expect(readConsent(storage, { now, privacySignal: false, withAds })).toEqual({
      analytics: 'unset',
      ads: 'unset',
    });
  });

  it('reads both purposes from a version 2 record', () => {
    expect(readConsent(both('denied', 'granted'), { now, privacySignal: false, withAds })).toEqual({
      analytics: 'denied',
      ads: 'granted',
      chosenAt: '2026-12-10T12:00:00.000Z',
    });
  });

  it('reads unset from a version 2 record missing a purpose it understands', () => {
    for (const storage of [both('granted', 'maybe'), both('maybe', 'granted')]) {
      expect(readConsent(storage, { now, privacySignal: false, withAds })).toEqual({
        analytics: 'unset',
        ads: 'unset',
      });
    }
  });

  it('reads denied for both under Global Privacy Control when nothing valid is stored', () => {
    expect(readConsent(memoryStorage(), { now, privacySignal: true, withAds })).toEqual({
      analytics: 'denied',
      ads: 'denied',
    });
  });

  it('denies ads under Global Privacy Control even after an Allow, and keeps the analytics answer', () => {
    expect(readConsent(both('granted', 'granted'), { now, privacySignal: true, withAds })).toEqual({
      analytics: 'granted',
      ads: 'denied',
      chosenAt: '2026-12-10T12:00:00.000Z',
    });
  });

  it('keeps a choice for one calendar year for both purposes', () => {
    const storage = both('granted', 'granted', '2025-12-11T09:30:00.000Z');
    expect(
      readConsent(storage, { now: new Date('2026-12-11T09:29:59Z'), privacySignal: false, withAds })
        .ads,
    ).toBe('granted');
    expect(
      readConsent(storage, {
        now: new Date('2026-12-11T09:30:00Z'),
        privacySignal: false,
        withAds,
      }),
    ).toEqual({ analytics: 'unset', ads: 'unset' });
  });

  it('stores version 2 and keeps the other purpose when only one changes', () => {
    const storage = both('granted', 'granted');
    const at = new Date('2026-12-11T09:30:00Z');
    writeConsent(storage, { ads: 'denied' }, new EventTarget(), at, { withAds });
    expect(JSON.parse(storage.getItem(consentKey) ?? '')).toEqual({
      v: 2,
      analytics: 'granted',
      ads: 'denied',
      at: '2026-12-11T09:30:00.000Z',
    });

    writeConsent(storage, 'denied', new EventTarget(), at, { withAds });
    expect(readConsent(storage, { now, privacySignal: false, withAds })).toEqual({
      analytics: 'denied',
      ads: 'denied',
      chosenAt: '2026-12-11T09:30:00.000Z',
    });
  });

  it('stores denied for a purpose never answered when the other one is', () => {
    const storage = memoryStorage();
    writeConsent(storage, { ads: 'granted' }, new EventTarget(), now, { withAds });
    expect(readConsent(storage, { now, privacySignal: false, withAds })).toMatchObject({
      analytics: 'denied',
      ads: 'granted',
    });
  });

  it('leaves ads unanswered when only analytics is answered', () => {
    const storage = memoryStorage();
    writeConsent(storage, 'granted', new EventTarget(), now, { withAds });
    expect(readConsent(storage, { now, privacySignal: false, withAds })).toMatchObject({
      analytics: 'granted',
      ads: 'unset',
    });
  });

  it('where ads are on by default, answering analytics keeps the ad spaces and opting out hides them', () => {
    const storage = memoryStorage();
    const { flags, root } = fakeRoot();
    const options = { withAds, adsDefault: true, privacySignal: false, root };
    writeConsent(storage, 'denied', new EventTarget(), now, options);
    expect(flags.has('data-ads-allowed')).toBe(true);
    writeConsent(storage, { ads: 'denied' }, new EventTarget(), now, options);
    expect(flags.has('data-ads-allowed')).toBe(false);
  });

  it('never shows ad spaces to a browser that sends Global Privacy Control', () => {
    const { flags, root } = fakeRoot();
    for (const adsDefault of [true, false]) {
      writeConsent(memoryStorage(), { ads: 'granted' }, new EventTarget(), now, {
        withAds,
        adsDefault,
        privacySignal: true,
        root,
      });
      expect(flags.has('data-ads-allowed')).toBe(false);
    }
  });

  it('keeps an opt-out past 12 months where ads are on by default, but not an Allow', () => {
    const read = (ads: string) =>
      readConsent(both('granted', ads, '2025-01-01T00:00:00.000Z'), {
        now,
        privacySignal: false,
        withAds,
        adsDefault: true,
      });
    expect(read('denied')).toMatchObject({ analytics: 'unset', ads: 'denied' });
    expect(read('granted')).toEqual({ analytics: 'unset', ads: 'unset' });
  });

  it('allows ads on a yes anywhere, and without an answer only where they are on by default', () => {
    expect(adsAllowed('granted', false)).toBe(true);
    expect(adsAllowed('unset', false)).toBe(false);
    expect(adsAllowed('unset', true)).toBe(true);
    expect(adsAllowed('denied', true)).toBe(false);
  });

  it('fires consentchange and shows or hides ad spaces at once', () => {
    const storage = memoryStorage();
    const target = new EventTarget();
    const heard = vi.fn();
    target.addEventListener(consentChangeEvent, heard);
    const { flags, root } = fakeRoot();

    writeConsent(storage, { analytics: 'denied', ads: 'granted' }, target, now, { withAds, root });
    expect(flags.has('data-ads-allowed')).toBe(true);
    writeConsent(storage, { ads: 'denied' }, target, now, { withAds, root });
    expect(flags.has('data-ads-allowed')).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('never stores ads or shows ad spaces with the switch off', () => {
    const storage = memoryStorage();
    const { flags, root } = fakeRoot();
    writeConsent(storage, { analytics: 'granted', ads: 'granted' }, new EventTarget(), now, {
      withAds: false,
      root,
    });
    expect(JSON.parse(storage.getItem(consentKey) ?? '')).toEqual({
      v: 1,
      analytics: 'granted',
      at: now.toISOString(),
    });
    expect(readConsent(storage, { now, privacySignal: false })).toEqual({
      analytics: 'granted',
      chosenAt: now.toISOString(),
    });
    expect(flags.size).toBe(0);
  });
});

describe('the flag script with ad spaces switched on', () => {
  const flagsAfter = (
    stored: string | null,
    {
      withAds = true,
      withAnalytics = true,
      privacySignal,
      region,
      timeZone = 'Europe/Paris',
    }: {
      withAds?: boolean;
      withAnalytics?: boolean;
      privacySignal?: boolean;
      region?: string;
      timeZone?: string;
    } = {},
  ) => {
    const attributes = new Set<string>();
    const document = { documentElement: { setAttribute: (name: string) => attributes.add(name) } };
    const localStorage = memoryStorage({
      ...(stored === null ? {} : { [consentKey]: stored }),
      ...(region ? { 'ads-region': region } : {}),
    });
    const navigator = privacySignal === undefined ? {} : { globalPrivacyControl: privacySignal };
    const Intl = { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) };
    new Function(
      'document',
      'localStorage',
      'navigator',
      'Intl',
      consentFlagScript(withAds, withAnalytics),
    )(document, localStorage, navigator, Intl);
    return attributes;
  };
  const recent = new Date(Date.now() - 86_400_000).toISOString();
  const v2 = (analytics: string, ads: string, at = recent) =>
    JSON.stringify({ v: 2, analytics, ads, at });

  it('is the existing script with the switch off', () => {
    expect(consentFlagScript(false)).toBe(consentAskScript);
  });

  it('allows ads only for a valid granted version 2 record', () => {
    const cases: [string | null, boolean][] = [
      [null, false],
      [v2('denied', 'granted'), true],
      [v2('granted', 'denied'), false],
      [v2('granted', 'maybe'), false],
      [v2('granted', 'granted', '2020-01-01T00:00:00.000Z'), false],
      [JSON.stringify({ v: 1, analytics: 'granted', ads: 'granted', at: recent }), false],
    ];
    for (const [stored, allowed] of cases) {
      expect(flagsAfter(stored).has('data-ads-allowed'), String(stored)).toBe(allowed);
    }
    expect(
      flagsAfter(v2('granted', 'granted'), { privacySignal: true }).has('data-ads-allowed'),
    ).toBe(false);
  });

  const byDefault = ['data-ads-default', 'data-ads-allowed'];

  it('where ads are on by default, allows them until an opt-out and asks about analytics alone', () => {
    const region = 'default';
    expect([...flagsAfter(null, { region })]).toEqual([...byDefault, 'data-consent-ask']);
    expect([...flagsAfter(null, { region, withAnalytics: false })]).toEqual(byDefault);
    expect([...flagsAfter(v2('denied', 'granted'), { region })]).toEqual(byDefault);
    expect([...flagsAfter(record('granted', recent, 2), { region })]).toEqual(byDefault);
    expect([...flagsAfter(v2('denied', 'denied'), { region })]).toEqual(['data-ads-default']);
    expect([...flagsAfter(null, { region, privacySignal: true })]).toEqual(['data-ads-default']);
  });

  it('keeps an opt-out older than 12 months only where ads are on by default', () => {
    const old = v2('denied', 'denied', '2020-01-01T00:00:00.000Z');
    expect(flagsAfter(old, { region: 'default' }).has('data-ads-allowed')).toBe(false);
    expect([...flagsAfter(old, { region: 'ask' })]).toEqual(['data-consent-ask']);
  });

  it('asks about ads after an analytics-only answer where ads wait for a yes', () => {
    expect([...flagsAfter(record('granted', recent, 2), { region: 'ask' })]).toEqual([
      'data-consent-ask',
    ]);
  });

  it('guesses from the time zone until a region is stored, and an unclear one asks first', () => {
    for (const timeZone of ['America/New_York', 'Asia/Kolkata', 'Australia/Sydney']) {
      expect(flagsAfter(null, { timeZone }).has('data-ads-default'), timeZone).toBe(true);
      expect(flagsAfter(null, { timeZone, region: 'ask' }).has('data-ads-default')).toBe(false);
    }
    for (const timeZone of ['Europe/London', 'Atlantic/Reykjavik', 'UTC', '']) {
      expect([...flagsAfter(null, { timeZone })], timeZone).toEqual(['data-consent-ask']);
    }
  });

  it('asks exactly when no valid version 2 record is stored and no privacy signal is sent', () => {
    for (const stored of [null, record('granted', recent), v2('granted', 'maybe')]) {
      expect(flagsAfter(stored).has('data-consent-ask'), String(stored)).toBe(true);
      expect(flagsAfter(stored, { privacySignal: true }).has('data-consent-ask')).toBe(false);
    }
    expect(flagsAfter(v2('denied', 'denied')).has('data-consent-ask')).toBe(false);
  });

  it('never allows ads with the switch off', () => {
    expect(flagsAfter(v2('granted', 'granted'), { withAds: false }).has('data-ads-allowed')).toBe(
      false,
    );
  });
});

describe('the purposes the banner asks about', () => {
  it('asks only about what is switched on, analytics first', () => {
    expect(askedPurposes({ analytics: false, ads: false })).toEqual([]);
    expect(askedPurposes({ analytics: true, ads: false })).toEqual(['analytics']);
    expect(askedPurposes({ analytics: false, ads: true })).toEqual(['ads']);
    expect(askedPurposes({ analytics: true, ads: true })).toEqual(['analytics', 'ads']);
  });
});
