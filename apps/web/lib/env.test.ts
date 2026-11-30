import { describe, expect, it } from 'vitest';
import { readApiBaseUrl } from './env';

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
