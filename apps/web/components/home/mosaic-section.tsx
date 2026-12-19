import type { Game } from '@wgp/api-contract';
import type { ReactNode } from 'react';
import { Mosaic } from '../ui/mosaic';
import { SectionHeading } from '../ui/section-heading';
import { SectionSubline } from '../ui/section-subline';
import { SeeAll } from '../ui/see-all';

export function MosaicSection({
  id,
  title,
  subline,
  games,
  seeAllHref,
  now,
}: {
  id: string;
  title: string;
  subline?: ReactNode;
  games: Game[];
  seeAllHref?: string;
  now: number;
}) {
  if (games.length === 0) return null;
  return (
    <section aria-labelledby={id} className="min-w-0 flex-[999_1_520px]">
      <SectionHeading id={id} action={seeAllHref ? <SeeAll href={seeAllHref} /> : null}>
        {title}
      </SectionHeading>
      {subline ? <SectionSubline>{subline}</SectionSubline> : null}
      <div className={subline ? undefined : 'mt-3 md:mt-4'}>
        <Mosaic games={games} now={now} />
      </div>
    </section>
  );
}
