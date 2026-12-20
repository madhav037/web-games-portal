import { type CategoryMapping, categorySlugMapper } from './categories.js';

const gamedistributionCategoriesByCategory: CategoryMapping = {
  puzzle: ['Puzzle', 'Jigsaw', 'Match-3', 'Mahjong & Connect', 'Merge', 'Bubble Shooter'],
  arcade: ['Agility'],
  action: ['Battle'],
  simulation: ['Simulation'],
  'platformer-obby': [],
  adventure: ['Adventure'],
  'racing-driving': ['Racing & Driving'],
  shooting: ['Shooter'],
  'idle-clicker': [],
  '2-player-multiplayer': ['.IO'],
  strategy: ['Strategy'],
  animals: [],
  'board-card': ['Boardgames', 'Cards', 'Mahjong & Connect'],
  sports: ['Sports', 'Football', 'Basketball'],
  'dress-up-makeover': ['Dress-up'],
  'word-quiz': ['Quiz', 'Educational'],
  cooking: ['Cooking'],
};

export const gamedistributionCategorySlugs = categorySlugMapper(
  gamedistributionCategoriesByCategory,
);
