export const adPlacements = ['game-below', 'game-side', 'home-row', 'home-side'] as const;

export type AdPlacement = (typeof adPlacements)[number];

export const isAdPlacement = (name: string): name is AdPlacement =>
  (adPlacements as readonly string[]).includes(name);
