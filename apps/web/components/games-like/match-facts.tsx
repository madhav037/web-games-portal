import type { GamesLikeItem } from '@wgp/api-contract';
import { matchFacts } from '../../lib/games-like';

export function MatchFacts({ item }: { item: GamesLikeItem }) {
  const { categories, tags, devices } = matchFacts(item);
  return (
    <>
      <span className="block font-bold">
        Shares {categories ? <b className="font-extrabold text-ink">{categories}</b> : null}
        {categories && tags ? ' · ' : null}
        {tags}
      </span>
      {devices ? <span className="mt-0.5 block">{devices}</span> : null}
    </>
  );
}
