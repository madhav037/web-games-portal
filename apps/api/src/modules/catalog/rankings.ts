export const rankingCacheSeconds = 300;
export const minimumQualifyingGames = 6;

export const popular = {
  days: 7,
  minimumPlays: 10,
} as const;

export const trending = {
  recentDays: 2,
  baselineDays: 14,
  minimumPlays: 20,
  baselineFactor: 2,
  scoreFloor: 10,
} as const;
