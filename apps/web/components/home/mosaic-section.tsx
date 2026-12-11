import type { Game } from '@wgp/api-contract';
import { Mosaic } from '../ui/mosaic';
import { SectionHeading } from '../ui/section-heading';
import { SeeAll } from '../ui/see-all';

export function MosaicSection({
  id,
  title,
  games,
  seeAllHref,
  now,
}: {
  id: string;
  title: string;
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
      <div className="mt-3 md:mt-4">
        <Mosaic games={games} now={now} />
      </div>
    </section>
  );
}
