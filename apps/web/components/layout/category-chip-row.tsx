import { connection } from 'next/server';
import { categoryLooks, listCategoriesOrNone } from '../../lib/categories';
import { Chip } from '../ui/chip';

export async function CategoryChipRow() {
  await connection();
  const categories = await listCategoriesOrNone();
  if (categories.length === 0) return null;
  return (
    <nav aria-label="Categories" className="hidden md:block">
      <ul className="page-container flex gap-3 overflow-x-auto pt-2 pb-4 [scrollbar-width:none]">
        {categories.map(({ slug, name }) => (
          <li key={slug} className="shrink-0">
            <Chip href={`/category/${slug}`} look={categoryLooks[slug]}>
              {name}
            </Chip>
          </li>
        ))}
      </ul>
    </nav>
  );
}
