import Link from 'next/link';
import type { ReactNode } from 'react';

export function SectionHeading({
  id,
  seeAllHref,
  children,
}: {
  id: string;
  seeAllHref?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="text-display-lg">
        {children}
      </h2>
      {seeAllHref && (
        <Link
          href={seeAllHref}
          className="inline-flex min-h-11 items-center rounded-full px-2.5 text-sm font-extrabold text-soft"
        >
          See all
        </Link>
      )}
    </div>
  );
}
