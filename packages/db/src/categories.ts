export const categories = [
  { slug: 'puzzle', name: 'Puzzle' },
  { slug: 'arcade', name: 'Arcade' },
  { slug: 'action', name: 'Action' },
  { slug: 'simulation', name: 'Simulation' },
  { slug: 'platformer-obby', name: 'Platformer & Obby' },
  { slug: 'adventure', name: 'Adventure' },
  { slug: 'racing-driving', name: 'Racing & Driving' },
  { slug: 'shooting', name: 'Shooting' },
  { slug: 'idle-clicker', name: 'Idle & Clicker' },
  { slug: '2-player-multiplayer', name: '2 Player & Multiplayer' },
  { slug: 'strategy', name: 'Strategy' },
  { slug: 'animals', name: 'Animals' },
  { slug: 'board-card', name: 'Board & Card' },
  { slug: 'sports', name: 'Sports' },
  { slug: 'dress-up-makeover', name: 'Dress-up & Makeover' },
  { slug: 'word-quiz', name: 'Word & Quiz' },
  { slug: 'cooking', name: 'Cooking' },
] as const;

export type CategorySlug = (typeof categories)[number]['slug'];

export const categorySlugList: readonly CategorySlug[] = categories.map(({ slug }) => slug);

export function isCategorySlug(slug: string): slug is CategorySlug {
  return (categorySlugList as readonly string[]).includes(slug);
}
