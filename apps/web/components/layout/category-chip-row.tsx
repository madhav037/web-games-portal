import { connection } from 'next/server';
import { Suspense } from 'react';
import { listCategoriesOrNone } from '../../lib/categories';
import { categoryLooks } from '../../lib/category-looks';
import { Chip } from '../ui/chip';

const rowClassName = 'page-container flex gap-3 overflow-x-auto pt-2 pb-4 no-scrollbar';

export function CategoryChipRow() {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="hidden md:block">
          <div className={rowClassName}>
            <div className="min-h-11" />
          </div>
        </div>
      }
    >
      <CategoryChips />
    </Suspense>
  );
}

async function CategoryChips() {
  // shortcut: makes every route dynamic and reads the Categories uncached on each view, cache the read or move the shell into a (site) route group before spec 6 switches to ISR
  await connection();
  const categories = await listCategoriesOrNone();
  if (categories.length === 0) return null;
  return (
    <nav aria-label="Categories" className="hidden md:block">
      <ul className={rowClassName}>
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
