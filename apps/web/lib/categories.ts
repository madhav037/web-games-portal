import type { Category, CategorySlug } from '@wgp/api-contract';
import type { IconName } from '../components/ui/icon';
import { apiClient } from './api';

export type CategoryLook = { colour: string; icon: IconName };

export const categoryLooks: Record<CategorySlug, CategoryLook> = {
  action: { colour: '#ff4d6d', icon: 'action' },
  'racing-driving': { colour: '#ff4f2b', icon: 'racing' },
  cooking: { colour: '#ff8a1f', icon: 'cooking' },
  'idle-clicker': { colour: '#ffb020', icon: 'idle' },
  '2-player-multiplayer': { colour: '#ffc21a', icon: 'friends' },
  arcade: { colour: '#d4e83a', icon: 'arcade' },
  animals: { colour: '#8fd14f', icon: 'animals' },
  sports: { colour: '#2fcb6e', icon: 'sports' },
  adventure: { colour: '#3ccb9a', icon: 'adventure' },
  simulation: { colour: '#2ec4b6', icon: 'simulation' },
  'platformer-obby': { colour: '#3bc6e0', icon: 'platformer' },
  puzzle: { colour: '#3d9bff', icon: 'puzzle' },
  'word-quiz': { colour: '#7fa8ff', icon: 'word' },
  strategy: { colour: '#9c9cff', icon: 'strategy' },
  'board-card': { colour: '#c39bff', icon: 'board' },
  shooting: { colour: '#e88cf5', icon: 'shooting' },
  'dress-up-makeover': { colour: '#ff7ac8', icon: 'dressup' },
};

const categoriesTimeoutMs = 3000;

export async function listCategoriesOrNone(): Promise<Category[]> {
  try {
    const { data } = await apiClient(AbortSignal.timeout(categoriesTimeoutMs)).listCategories();
    return data.filter(({ slug }) => Object.hasOwn(categoryLooks, slug));
  } catch (error) {
    console.error('Categories unavailable, hiding the chip row', error);
    return [];
  }
}
