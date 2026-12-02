import type { CategorySummary } from '@wgp/api-contract';
import { cache } from 'react';
import { apiClient } from './api';
import { categoryLooks } from './category-looks';

const categoriesTimeoutMs = 3000;

const isKnown = ({ slug }: CategorySummary) => Object.hasOwn(categoryLooks, slug);

export const listCategories = cache(async (): Promise<CategorySummary[]> =>
  (await apiClient().listCategories()).data.filter(isKnown),
);

export async function listCategoriesOrNone(): Promise<CategorySummary[]> {
  try {
    const { data } = await apiClient(AbortSignal.timeout(categoriesTimeoutMs)).listCategories();
    return data.filter(isKnown);
  } catch (error) {
    console.error('Categories unavailable, hiding the chip row', error);
    return [];
  }
}
