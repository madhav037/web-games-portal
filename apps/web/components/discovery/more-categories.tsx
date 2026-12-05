import type { CategorySlug } from '@wgp/api-contract';
import { listCategoriesOrNone } from '../../lib/categories';
import { SectionHeading } from '../ui/section-heading';
import { CategoryBlocks } from './category-blocks';

export async function MoreCategories({
  except,
  title = 'More categories',
}: {
  except?: CategorySlug;
  title?: string;
}) {
  const categories = (await listCategoriesOrNone()).filter(({ slug }) => slug !== except);
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="more-categories" className="mt-12 md:mt-16">
      <SectionHeading id="more-categories">{title}</SectionHeading>
      <div className="mt-4">
        <CategoryBlocks categories={categories} />
      </div>
    </section>
  );
}
