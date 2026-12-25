import type { AdsRegion } from '../../../lib/ads-region';

const euCountries =
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE';
const euTerritoriesWithTheirOwnCode = 'AX GF GP MF MQ RE YT';
const askFirst = new Set(
  `${euCountries} ${euTerritoriesWithTheirOwnCode} IS LI NO GB CH`.split(' '),
);
const unknownCountries = new Set(['XX', 'T1']);

function regionOf(country: string | null): AdsRegion {
  const known = country && /^[A-Z]{2}$/.test(country) && !unknownCountries.has(country);
  return known && !askFirst.has(country) ? 'default' : 'ask';
}

export function GET(request: Request): Response {
  return Response.json(
    { region: regionOf(request.headers.get('cf-ipcountry')) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
