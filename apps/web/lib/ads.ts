import type { AdPlacement } from './ad-placements';
import { readAdsenseClient, readAdsenseSlots } from './env';

export const adsenseClient = readAdsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT);

const adUnitIds = readAdsenseSlots(process.env.NEXT_PUBLIC_ADSENSE_SLOTS);

export const adUnitId = (placement: AdPlacement): string | undefined => adUnitIds[placement];

export const adSpaceOn = (placement: AdPlacement): boolean =>
  Boolean(adsenseClient && adUnitIds[placement]);
