import { describe, expect, it } from 'vitest';
import {
  readApiBaseUrl,
  readCatalogRevalidateSeconds,
  readContactEmail,
  readGa4MeasurementId,
  readIndexNowKey,
  readRevalidateSecret,
  readFriendRooms,
  readSwipeFeed,
  readSiteIndexing,
  readSentryDsn,
  readSentryEnvironment,
  readSiteUrl,
} from './env';

describe('API base URL check', () => {
  it('accepts an http URL', () => {
    expect(readApiBaseUrl('http://localhost:3001')).toBe('http://localhost:3001');
  });

  it('refuses a missing value', () => {
    expect(() => readApiBaseUrl(undefined)).toThrow(/API_BASE_URL .* got: nothing/);
  });

  it('refuses a value that is not an http(s) URL', () => {
    expect(() => readApiBaseUrl('ftp://localhost')).toThrow(/got: "ftp:\/\/localhost"/);
    expect(() => readApiBaseUrl('localhost:3001')).toThrow(/API_BASE_URL/);
  });
});

describe('Catalog refresh time check', () => {
  it('defaults to 10 minutes', () => {
    expect(readCatalogRevalidateSeconds(undefined)).toBe(600);
  });

  it('accepts a whole number of seconds', () => {
    expect(readCatalogRevalidateSeconds('5')).toBe(5);
  });

  it('refuses anything but a whole number of at least 1', () => {
    for (const value of ['0', '-5', '1.5', 'ten', '', '5s']) {
      expect(() => readCatalogRevalidateSeconds(value)).toThrow(/CATALOG_REVALIDATE_SECONDS/);
    }
  });
});

describe('site address check', () => {
  it('accepts an https URL', () => {
    expect(readSiteUrl('https://games.example.com')).toBe('https://games.example.com');
  });

  it('refuses a missing value', () => {
    expect(() => readSiteUrl(undefined)).toThrow(/SITE_URL .* got: nothing/);
  });

  it('refuses a path or another scheme', () => {
    expect(() => readSiteUrl('/games')).toThrow(/SITE_URL/);
    expect(() => readSiteUrl('ftp://games.example.com')).toThrow(/SITE_URL/);
  });
});

describe('indexing switch', () => {
  it('is off unless set', () => {
    expect(readSiteIndexing(undefined)).toBe(false);
    expect(readSiteIndexing('')).toBe(false);
  });

  it('reads on and off', () => {
    expect(readSiteIndexing('on')).toBe(true);
    expect(readSiteIndexing('off')).toBe(false);
  });

  it('refuses anything else', () => {
    expect(() => readSiteIndexing('true')).toThrow(/SITE_INDEXING must be on or off, got: "true"/);
  });
});

describe('friend rooms switch', () => {
  it('is off unless set to on', () => {
    expect(readFriendRooms(undefined)).toBe(false);
    expect(readFriendRooms('off')).toBe(false);
    expect(readFriendRooms('on')).toBe(true);
  });

  it('refuses anything else', () => {
    expect(() => readFriendRooms('yes')).toThrow(/FRIEND_ROOMS must be on or off, got: "yes"/);
  });
});

describe('swipe feed switch', () => {
  it('is off unless set to on', () => {
    expect(readSwipeFeed(undefined)).toBe(false);
    expect(readSwipeFeed('off')).toBe(false);
    expect(readSwipeFeed('on')).toBe(true);
  });

  it('refuses anything else', () => {
    expect(() => readSwipeFeed('yes')).toThrow(/SWIPE_FEED must be on or off, got: "yes"/);
  });
});

describe('refresh secret check', () => {
  it('is unset when missing or empty', () => {
    expect(readRevalidateSecret(undefined)).toBeUndefined();
    expect(readRevalidateSecret('')).toBeUndefined();
  });

  it('accepts a secret of at least 32 characters', () => {
    expect(readRevalidateSecret('a'.repeat(32))).toBe('a'.repeat(32));
  });

  it('refuses a shorter secret without printing it', () => {
    expect(() => readRevalidateSecret('short-secret-value')).toThrow(/REVALIDATE_SECRET/);
    expect(() => readRevalidateSecret('short-secret-value')).not.toThrow(/short-secret-value/);
  });
});

describe('IndexNow key check', () => {
  it('is unset when missing or empty', () => {
    expect(readIndexNowKey(undefined)).toBeUndefined();
    expect(readIndexNowKey('')).toBeUndefined();
  });

  it('accepts 8 to 128 letters, digits and dashes', () => {
    expect(readIndexNowKey('abcd-123')).toBe('abcd-123');
    expect(readIndexNowKey('A'.repeat(128))).toBe('A'.repeat(128));
  });

  it('refuses any other key without printing it', () => {
    for (const key of ['short', 'has_underscore_0123', 'x'.repeat(129), 'dots.in.key']) {
      expect(() => readIndexNowKey(key)).toThrow(/INDEXNOW_KEY/);
      expect(() => readIndexNowKey(key)).not.toThrow(key);
    }
  });
});

describe('Sentry DSN check', () => {
  it('is off when unset or empty', () => {
    expect(readSentryDsn('SENTRY_DSN', undefined)).toBeUndefined();
    expect(readSentryDsn('SENTRY_DSN', '')).toBeUndefined();
  });

  it('accepts a DSN', () => {
    const dsn = 'https://public@o1.ingest.us.sentry.io/42';
    expect(readSentryDsn('NEXT_PUBLIC_SENTRY_DSN', dsn)).toBe(dsn);
  });

  it('refuses a value that is not a DSN, naming the setting', () => {
    expect(() => readSentryDsn('NEXT_PUBLIC_SENTRY_DSN', 'https://o1.ingest.sentry.io')).toThrow(
      /NEXT_PUBLIC_SENTRY_DSN must look like https:\/\/<key>@<host>\/<project id>/,
    );
  });
});

describe('Sentry environment', () => {
  it('defaults to development', () => {
    expect(readSentryEnvironment(undefined)).toBe('development');
    expect(readSentryEnvironment('')).toBe('development');
    expect(readSentryEnvironment('production')).toBe('production');
  });
});

describe('Contact address check', () => {
  it('is unset when missing or empty while indexing is off', () => {
    expect(readContactEmail(undefined, false)).toBeUndefined();
    expect(readContactEmail('', false)).toBeUndefined();
  });

  it('accepts a plain email address', () => {
    expect(readContactEmail('hello@games.example.com', true)).toBe('hello@games.example.com');
  });

  it('refuses a value that is not a plain email address', () => {
    for (const value of [
      'hello',
      'hello@example',
      '@example.com',
      'a b@example.com',
      'mailto:a@b.co',
    ]) {
      expect(() => readContactEmail(value, false)).toThrow(
        /CONTACT_EMAIL must be an email address/,
      );
    }
  });

  it('refuses a missing value while indexing is on', () => {
    expect(() => readContactEmail(undefined, true)).toThrow(
      /CONTACT_EMAIL is required when SITE_INDEXING=on/,
    );
    expect(() => readContactEmail('', true)).toThrow(/CONTACT_EMAIL is required/);
  });
});

describe('GA4 measurement ID check', () => {
  it('allows an empty or missing value, which keeps GA4 off', () => {
    expect(readGa4MeasurementId(undefined)).toBeUndefined();
    expect(readGa4MeasurementId('')).toBeUndefined();
  });

  it('accepts G- and 4 to 16 upper-case letters and digits', () => {
    expect(readGa4MeasurementId('G-AB12')).toBe('G-AB12');
    expect(readGa4MeasurementId('G-1A2B3C4D5E')).toBe('G-1A2B3C4D5E');
    expect(readGa4MeasurementId('G-ABCDEFGHIJ123456')).toBe('G-ABCDEFGHIJ123456');
  });

  it('refuses anything else, naming the example env file', () => {
    for (const value of [
      'G-ABC',
      'G-ABCDEFGHIJ1234567',
      'g-1A2B3C4D5E',
      'G-1a2b3c4d5e',
      'UA-12345-1',
      'AW-123456789',
      ' G-1A2B3C4D5E',
      'G-1A2B3C4D5E"',
    ]) {
      expect(() => readGa4MeasurementId(value), value).toThrow(
        /NEXT_PUBLIC_GA4_MEASUREMENT_ID .*apps\/web\/\.env\.example/,
      );
    }
  });
});
