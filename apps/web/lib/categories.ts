import type { Category } from '@wgp/api-contract';
import { apiClient } from './api';
import { categoryLooks } from './category-looks';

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
