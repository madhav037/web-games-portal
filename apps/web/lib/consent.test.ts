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

const askedBefore = (stored: string | null, storage?: Storage): boolean => {
  const root = { attributes: new Set<string>() };
  const document = {
    documentElement: { setAttribute: (name: string) => root.attributes.add(name) },
  };
  const localStorage = storage ?? memoryStorage(stored === null ? {} : { [consentKey]: stored });
  new Function('document', 'localStorage', consentAskScript)(document, localStorage);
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
      expect(readConsent(storage)).toEqual({ analytics });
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
      expect(readConsent(storage)).toEqual({ analytics: 'granted' });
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
    expect(askedBefore(null, throwingStorage())).toBe(true);
  });
});
