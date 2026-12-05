const weekMs = 7 * 86_400_000;

export function isAddedThisWeek(publishedAt: string, now: number): boolean {
  return now - Date.parse(publishedAt) < weekMs;
}
