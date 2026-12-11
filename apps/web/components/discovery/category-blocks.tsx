import type { CategorySummary } from '@wgp/api-contract';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { categoryLooks } from '../../lib/category-looks';
import { thumbnailSrcSet } from '../ui/game-tile';
import { CategoryIcon } from '../ui/category-icon';

export function CategoryBlocks({ categories }: { categories: CategorySummary[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-3.5 md:grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] md:gap-4">
      {categories
        .filter(({ gameCount }) => gameCount > 0)
        .map(({ slug, name, thumbnailUrl }) => {
          const look = categoryLooks[slug];
          return (
            <li key={slug}>
              <Link
                href={`/category/${slug}`}
                style={{ '--cat': look.colour, '--tilt': `${look.tilt}deg` } as CSSProperties}
                className="relative flex min-h-23 flex-col justify-between gap-2 rounded-lg bg-(--cat) p-3 text-on-brand motion-lift motion-press motion-press-tile md:min-h-28 md:p-4"
              >
                <CategoryIcon name={look.icon} size={24} />
                <span className="relative z-1 max-w-[62%] font-display text-lg leading-[1.05] font-bold md:text-display-sm">
                  {name}
                </span>
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    srcSet={thumbnailSrcSet(thumbnailUrl)}
                    sizes="(min-width: 768px) 92px, 66px"
                    alt=""
                    width={92}
                    height={92}
                    loading="lazy"
                    decoding="async"
                    className="absolute -right-1.5 -bottom-2.5 size-16.5 rotate-(--tilt) rounded-md border-heavy border-white bg-skeleton object-cover shadow-lift md:size-23"
                  />
                ) : null}
              </Link>
            </li>
          );
        })}
    </ul>
  );
}
