import { describe, expect, it } from 'vitest';
import { readApiBaseUrl, readSiteIndexing, readSiteUrl } from './env';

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
