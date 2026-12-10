import { type CategoryMapping, categorySlugMapper } from './categories.js';

// shortcut: provisional values from the sample and obvious names, extend from the live feed's distinct `category` values once the owner can read it
const gamepixCategoriesByCategory: CategoryMapping = {
  puzzle: ['puzzle', 'puzzles', 'match-3', 'mahjong', 'hidden-object'],
  arcade: ['arcade', 'skill', 'classic'],
  action: ['action', 'fighting'],
  simulation: ['simulation'],
  'platformer-obby': ['platform', 'platformer'],
  adventure: ['adventure', 'rpg'],
  'racing-driving': ['racing', 'driving'],
  shooting: ['shooting', 'shooter'],
  'idle-clicker': ['idle', 'clicker'],
  '2-player-multiplayer': ['multiplayer', '2-player', 'two-player', 'io'],
  strategy: ['strategy', 'tower-defense'],
  animals: ['animals'],
  'board-card': ['board', 'cards', 'card', 'mahjong', 'solitaire'],
  sports: ['sports', 'sport'],
  'dress-up-makeover': ['girls', 'dress-up', 'makeover'],
  'word-quiz': ['word', 'words', 'quiz', 'trivia'],
  cooking: ['cooking'],
};

const gamepixSlugs = categorySlugMapper(gamepixCategoriesByCategory);

export function gamepixCategorySlugs(category: string | undefined): string[] {
  return category === undefined ? [] : gamepixSlugs([category]);
}
