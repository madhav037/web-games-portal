import { describe, expect, it } from 'vitest';
import { readApiBaseUrl, readCatalogRevalidateSeconds } from './env';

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
