import type { CategorySlug } from '@wgp/api-contract';

export type Mood = { label: string; href: string; look: CategorySlug };

// shortcut: hand-picked moods mapped to one Category or Tag page each, move them to an editor-managed list with the admin panel (month 2)
export const moods: Mood[] = [
  { label: 'With a friend', href: '/category/2-player-multiplayer', look: '2-player-multiplayer' },
  { label: 'Brain teasers', href: '/tag/brain-training', look: 'puzzle' },
  { label: 'Chill', href: '/tag/relaxing', look: 'simulation' },
  { label: 'Racing', href: '/category/racing-driving', look: 'racing-driving' },
  { label: 'Cute animals', href: '/category/animals', look: 'animals' },
  { label: 'Dress up', href: '/category/dress-up-makeover', look: 'dress-up-makeover' },
];
