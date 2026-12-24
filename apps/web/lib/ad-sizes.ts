import type { AdPlacement } from './ad-placements';

export const adBreakpoints = ['phone', 'md', 'lg', 'xl'] as const;

export type AdBreakpoint = (typeof adBreakpoints)[number];

export type AdSize = { width: number; height: number } | 'none';

const mediumRectangle = { width: 300, height: 250 };
const leaderboard = { width: 728, height: 90 };
const halfPage = { width: 300, height: 600 };

export const adSizes: Record<AdPlacement, Record<AdBreakpoint, AdSize>> = {
  'game-below': {
    phone: mediumRectangle,
    md: mediumRectangle,
    lg: mediumRectangle,
    xl: leaderboard,
  },
  'game-side': { phone: 'none', md: 'none', lg: halfPage, xl: halfPage },
  'home-row': { phone: mediumRectangle, md: mediumRectangle, lg: leaderboard, xl: leaderboard },
  'home-side': { phone: 'none', md: 'none', lg: 'none', xl: halfPage },
};

export const adSpaceNames: Record<AdPlacement, string> = {
  'game-below': 'Advertisement below the game',
  'game-side': 'Advertisement beside the game',
  'home-row': 'Advertisement between rows of games',
  'home-side': 'Advertisement beside the games',
};
