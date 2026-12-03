import type { ApiClient, CategorySummary } from '@wgp/api-contract';
import { cache } from 'react';
import { apiClient, loadOptional } from './api';
import { categoryLooks } from './category-looks';

async function knownCategories(api: ApiClient): Promise<CategorySummary[]> {
  return (await api.listCategories()).data.filter(({ slug }) => Object.hasOwn(categoryLooks, slug));
}

export const listCategories = cache(() => knownCategories(apiClient()));

export const listCategoriesOrNone = cache(() => loadOptional('Categories', knownCategories));
