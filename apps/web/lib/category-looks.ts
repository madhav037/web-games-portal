import type { CategorySlug } from '@wgp/api-contract';
import type { CategoryIconName } from '../components/ui/category-icon';

export type CategoryLook = { colour: string; icon: CategoryIconName; sound: string; tilt: number };

export const categoryLooks: Record<CategorySlug, CategoryLook> = {
  action: { colour: '#ff4d6d', icon: 'action', sound: 'ZAP!', tilt: -6 },
  'racing-driving': { colour: '#ff7043', icon: 'racing', sound: 'VROOM!', tilt: 7 },
  cooking: { colour: '#ff8a1f', icon: 'cooking', sound: 'SIZZLE!', tilt: -8 },
  'idle-clicker': { colour: '#ffb020', icon: 'idle', sound: 'CLICK!', tilt: 5 },
  '2-player-multiplayer': { colour: '#ffe03a', icon: 'friends', sound: 'VS!', tilt: -4 },
  arcade: { colour: '#d4e83a', icon: 'arcade', sound: 'BLIP!', tilt: 8 },
  animals: { colour: '#8fd14f', icon: 'animals', sound: 'MEOW!', tilt: -7 },
  sports: { colour: '#2fcb6e', icon: 'sports', sound: 'SWISH!', tilt: 6 },
  adventure: { colour: '#3ccb9a', icon: 'adventure', sound: 'GO!', tilt: -5 },
  simulation: { colour: '#2ec4b6', icon: 'simulation', sound: 'BUILD!', tilt: 9 },
  'platformer-obby': { colour: '#3bc6e0', icon: 'platformer', sound: 'BOING!', tilt: -9 },
  puzzle: { colour: '#3d9bff', icon: 'puzzle', sound: 'CLICK!', tilt: 4 },
  'word-quiz': { colour: '#7fa8ff', icon: 'word', sound: 'A-HA!', tilt: -6 },
  strategy: { colour: '#9c9cff', icon: 'strategy', sound: 'HMM…', tilt: 7 },
  'board-card': { colour: '#c39bff', icon: 'board', sound: 'TAP!', tilt: -3 },
  shooting: { colour: '#e88cf5', icon: 'shooting', sound: 'PEW!', tilt: 5 },
  'dress-up-makeover': { colour: '#ff7ac8', icon: 'dressup', sound: 'TA-DA!', tilt: -8 },
};

const uncategorisedLook: CategoryLook = {
  colour: 'var(--color-sun)',
  icon: 'arcade',
  sound: 'PLAY!',
  tilt: 0,
};

export function lookOf(slug: CategorySlug | undefined): CategoryLook {
  return (slug === undefined ? undefined : categoryLooks[slug]) ?? uncategorisedLook;
}
