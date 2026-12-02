import type { Category } from '@wgp/api-contract';
import { loadOptional } from './api';
import { categoryLooks } from './category-looks';

export function listCategoriesOrNone(): Promise<Category[]> {
  return loadOptional('Categories', async (api) =>
    (await api.listCategories()).data.filter(({ slug }) => Object.hasOwn(categoryLooks, slug)),
  );
}
