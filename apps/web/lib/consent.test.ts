import { describe, expect, it, vi } from 'vitest';
import {
  consentAskScript,
  consentChangeEvent,
  consentKey,
  readConsent,
  writeConsent,
} from './consent';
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
