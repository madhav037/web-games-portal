import type { CategorySummary } from '@wgp/api-contract';
import { cache } from 'react';
import { apiClient, loadOptional } from './api';
import { categoryLooks } from './category-looks';

const isKnown = ({ slug }: CategorySummary) => Object.hasOwn(categoryLooks, slug);

export const listCategories = cache(async (): Promise<CategorySummary[]> =>
  (await apiClient().listCategories()).data.filter(isKnown),
);

export function listCategoriesOrNone(): Promise<CategorySummary[]> {
  return loadOptional('Categories', async (api) =>
    (await api.listCategories()).data.filter(isKnown),
  );
}
