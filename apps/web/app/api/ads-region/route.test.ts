import { describe, expect, it } from 'vitest';
import { GET } from './route';

const answerFor = (country?: string) =>
  GET(
    new Request('http://web.test/api/ads-region', {
      headers: country === undefined ? {} : { 'cf-ipcountry': country },
    }),
  );
const regionFor = async (country?: string) =>
  ((await answerFor(country).json()) as { region: string }).region;

describe('GET /api/ads-region', () => {
  it.each(['US', 'CA', 'BR', 'IN', 'AU', 'JP', 'TR'])(
    'lets ads show by default in %s',
    async (country) => {
      expect(await regionFor(country)).toBe('default');
    },
  );

  it.each([
    ...'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(
      ' ',
    ),
    ...['IS', 'LI', 'NO'],
    ...['GB', 'CH'],
    ...['AX', 'GF', 'GP', 'MF', 'MQ', 'RE', 'YT'],
  ])('asks first in %s', async (country) => {
    expect(await regionFor(country)).toBe('ask');
  });

  it.each([
    ['no country header', undefined],
    ['an unknown country', 'XX'],
    ['a Tor visitor', 'T1'],
    ['an empty header', ''],
    ['a value that is not a country code', 'us'],
  ])('asks first for %s', async (_, country) => {
    expect(await regionFor(country)).toBe('ask');
  });

  it('is never cached and never names the country', async () => {
    const answer = answerFor('US');
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
    expect(await answer.json()).toEqual({ region: 'default' });
  });
});
