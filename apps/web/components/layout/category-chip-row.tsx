import { connection } from 'next/server';
import { apiClient } from '../../lib/api';
import { categoryLooks } from '../../lib/categories';
import { Chip } from '../ui/chip';

export async function CategoryChipRow() {
  await connection();
  const { data: categories } = await apiClient().listCategories();
  return (
    <nav aria-label="Categories" className="hidden md:block">
      <ul className="page-container flex gap-3 overflow-x-auto pt-2 pb-4 [scrollbar-width:none]">
        {categories.map(({ slug, name }) => (
          <li key={slug} className="shrink-0">
            <Chip href={`/category/${slug}`} {...categoryLooks[slug]}>
              {name}
            </Chip>
          </li>
        ))}
      </ul>
    </nav>
  );
}
