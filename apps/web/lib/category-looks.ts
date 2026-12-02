import type { CategorySlug } from '@wgp/api-contract';
import type { IconName } from '../components/ui/icon';

export type CategoryLook = { colour: string; icon: IconName; sound: string };

export const categoryLooks: Record<CategorySlug, CategoryLook> = {
  action: { colour: '#ff4d6d', icon: 'action', sound: 'ZAP!' },
  'racing-driving': { colour: '#ff4f2b', icon: 'racing', sound: 'VROOM!' },
  cooking: { colour: '#ff8a1f', icon: 'cooking', sound: 'SIZZLE!' },
  'idle-clicker': { colour: '#ffb020', icon: 'idle', sound: 'CLICK!' },
  '2-player-multiplayer': { colour: '#ffc21a', icon: 'friends', sound: 'VS!' },
  arcade: { colour: '#d4e83a', icon: 'arcade', sound: 'BLIP!' },
  animals: { colour: '#8fd14f', icon: 'animals', sound: 'MEOW!' },
  sports: { colour: '#2fcb6e', icon: 'sports', sound: 'SWISH!' },
  adventure: { colour: '#3ccb9a', icon: 'adventure', sound: 'GO!' },
  simulation: { colour: '#2ec4b6', icon: 'simulation', sound: 'BUILD!' },
  'platformer-obby': { colour: '#3bc6e0', icon: 'platformer', sound: 'BOING!' },
  puzzle: { colour: '#3d9bff', icon: 'puzzle', sound: 'CLICK!' },
  'word-quiz': { colour: '#7fa8ff', icon: 'word', sound: 'A-HA!' },
  strategy: { colour: '#9c9cff', icon: 'strategy', sound: 'HMM…' },
  'board-card': { colour: '#c39bff', icon: 'board', sound: 'TAP!' },
  shooting: { colour: '#e88cf5', icon: 'shooting', sound: 'PEW!' },
  'dress-up-makeover': { colour: '#ff7ac8', icon: 'dressup', sound: 'TA-DA!' },
};

const uncategorisedLook: CategoryLook = {
  colour: 'var(--color-sun)',
  icon: 'arcade',
  sound: 'PLAY!',
};

export function lookOf(slug: CategorySlug | undefined): CategoryLook {
  return (slug === undefined ? undefined : categoryLooks[slug]) ?? uncategorisedLook;
}
