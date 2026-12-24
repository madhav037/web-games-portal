import type { AdPlacement } from './ad-placements';
import { adsenseClient } from './adsense-client';
import { readAdsenseSlots } from './env';

export { adsenseClient };

const adUnitIds = readAdsenseSlots(process.env.NEXT_PUBLIC_ADSENSE_SLOTS);

export const adUnitId = (placement: AdPlacement): string | undefined => adUnitIds[placement];

export const adSpaceOn = (placement: AdPlacement): boolean =>
  Boolean(adsenseClient && adUnitIds[placement]);
