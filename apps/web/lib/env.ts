import { sentryDsnPattern } from '@wgp/observability/sentry-options';
import { type AdPlacement, adPlacements, isAdPlacement } from './ad-placements';

function readHttpUrl(name: string, example: string, value: string | undefined): string {
  if (!value || !URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(
      `${name} must be an http(s) URL such as ${example} (see apps/web/.env.example), got: ${value === undefined ? 'nothing' : JSON.stringify(value)}`,
    );
  }
  return value;
}

export function readApiBaseUrl(value: string | undefined): string {
  return readHttpUrl('API_BASE_URL', 'http://localhost:3001', value);
}

export function readSiteUrl(value: string | undefined): string {
  return readHttpUrl('SITE_URL', 'http://localhost:3000', value);
}

function readSwitch(name: string, value: string | undefined): boolean {
  if (value === undefined || value === '' || value === 'off') return false;
  if (value === 'on') return true;
  throw new Error(`${name} must be on or off, got: ${JSON.stringify(value)}`);
}

export const readSiteIndexing = (value: string | undefined) => readSwitch('SITE_INDEXING', value);

export const readFriendRooms = (value: string | undefined) => readSwitch('FRIEND_ROOMS', value);

export const friendRoomsOn = () => readFriendRooms(process.env.FRIEND_ROOMS);

export const readSwipeFeed = (value: string | undefined) => readSwitch('SWIPE_FEED', value);

export const swipeFeedOn = () => readSwipeFeed(process.env.SWIPE_FEED);

const plainEmail = /^[^\s@:]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function readContactEmail(value: string | undefined, indexing: boolean): string | undefined {
  if (!value) {
    if (indexing) {
      throw new Error(
        'CONTACT_EMAIL is required when SITE_INDEXING=on, so the Legal pages show a way to reach us (see apps/web/.env.example)',
      );
    }
    return undefined;
  }
  if (!plainEmail.test(value)) {
    throw new Error(
      `CONTACT_EMAIL must be an email address such as hello@example.com, got: ${JSON.stringify(value)}`,
    );
  }
  return value;
}

const defaultCatalogRevalidateSeconds = 600;

export function readCatalogRevalidateSeconds(value: string | undefined): number {
  if (value === undefined) return defaultCatalogRevalidateSeconds;
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(
      `CATALOG_REVALIDATE_SECONDS must be a whole number of seconds, at least 1 (default ${defaultCatalogRevalidateSeconds}), got: ${JSON.stringify(value)}`,
    );
  }
  return Number(value);
}

const minRevalidateSecretLength = 32;

export function readRevalidateSecret(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (value.length < minRevalidateSecretLength) {
    throw new Error(
      `REVALIDATE_SECRET must be at least ${minRevalidateSecretLength} characters (see apps/web/.env.example)`,
    );
  }
  return value;
}

export function readIndexNowKey(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(value)) {
    throw new Error(
      'INDEXNOW_KEY must be 8 to 128 letters, digits or dashes (see apps/web/.env.example)',
    );
  }
  return value;
}

export function readSentryDsn(name: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!sentryDsnPattern.test(value)) {
    throw new Error(
      `${name} must look like https://<key>@<host>/<project id> (see apps/web/.env.example)`,
    );
  }
  return value;
}

export function readSentryEnvironment(value: string | undefined): string {
  return value || 'development';
}

export function readGa4MeasurementId(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!/^G-[A-Z0-9]{4,16}$/.test(value)) {
    throw new Error(
      `NEXT_PUBLIC_GA4_MEASUREMENT_ID must be empty or G- and 4 to 16 upper-case letters and digits, such as G-1A2B3C4D5E (see apps/web/.env.example), got: ${JSON.stringify(value)}`,
    );
  }
  return value;
}

export function readAdsenseClient(value: string | undefined): string | undefined {
  if (!value || value === 'off') return undefined;
  if (!/^ca-pub-\d{16}$/.test(value)) {
    throw new Error(
      `NEXT_PUBLIC_ADSENSE_CLIENT must be empty or ca-pub- and 16 digits, such as ca-pub-1234567890123456 (see apps/web/.env.example), got: ${JSON.stringify(value)}`,
    );
  }
  return value;
}

export function readAdsenseSlots(value: string | undefined): Partial<Record<AdPlacement, string>> {
  if (!value || value === 'off') return {};
  const fail = (problem: string) =>
    new Error(
      `NEXT_PUBLIC_ADSENSE_SLOTS ${problem} (see apps/web/.env.example), got: ${JSON.stringify(value)}`,
    );
  const slots: Partial<Record<AdPlacement, string>> = {};
  for (const pair of value.split(',')) {
    const [name = '', id, ...rest] = pair.trim().split('=');
    if (!isAdPlacement(name)) {
      throw fail(
        `names ${JSON.stringify(name)}, which is not a placement (${adPlacements.join(', ')})`,
      );
    }
    if (rest.length > 0 || !/^\d{10}$/.test(id ?? '')) {
      throw fail('must be placement=id pairs separated by commas, each id 10 digits');
    }
    if (slots[name]) throw fail(`names ${name} twice`);
    slots[name] = id;
  }
  return slots;
}
