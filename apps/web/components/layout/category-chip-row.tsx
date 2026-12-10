import { connection } from 'next/server';
import { Suspense } from 'react';
import { listCategoriesOrNone } from '../../lib/categories';
import { categoryLooks } from '../../lib/category-looks';
import { Chip } from '../ui/chip';

const rowClassName = 'page-container flex flex-wrap gap-3 pt-2 pb-4';
// shortcut: sized for the 17 Category chips wrapping to 4 rows below lg and 3 from lg, re-measure when a Category is added or renamed
const wrappedRowHeight = 'min-h-53 lg:min-h-39';

export function CategoryChipRow() {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="hidden md:block">
          <div className={rowClassName}>
            <div className={wrappedRowHeight} />
          </div>
        </div>
      }
    >
      <CategoryChips />
    </Suspense>
  );
}

async function CategoryChips() {
  // shortcut: keeps /library and /_not-found rendered per request so the build never prerenders them without chips (no API at build time), drop it when the shell moves into a (site) route group or pages move to ISR at the hosting decision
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
