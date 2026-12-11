import type { RankedGame } from '@wgp/api-contract';
import { countPlays } from '../../lib/games';
import { Rail } from '../ui/rail';
import { RailTile } from '../ui/rail-tile';
import { SectionHeading } from '../ui/section-heading';
import { SectionSubline } from '../ui/section-subline';

const minimumRankedGames = 4;

function RankedRow({
  id,
  title,
  subline,
  games,
}: {
  id: string;
  title: string;
  subline: string;
  games: RankedGame[];
}) {
  return (
    <section aria-labelledby={id} className="min-w-0 md:flex-1">
      <SectionHeading id={id}>{title}</SectionHeading>
      <SectionSubline>{subline}</SectionSubline>
      <Rail>
        {games.map((game) => (
          <RailTile key={game.slug} game={game} note={countPlays(game.plays)} />
        ))}
      </Rail>
    </section>
  );
}

export function TrendingAndPopular({
  trending,
  popular,
}: {
  trending: RankedGame[];
  popular: RankedGame[];
}) {
  const showTrending = trending.length >= minimumRankedGames;
  const showPopular = popular.length >= minimumRankedGames;
  if (!showTrending && !showPopular) return null;
  return (
    <div className="mt-12 flex flex-col gap-10 md:mt-14 md:flex-row">
      {showTrending ? (
        <RankedRow
          id="trending"
          title="Trending"
          subline="Catching on in the last 2 days"
          games={trending}
        />
      ) : null}
      {showPopular ? (
        <RankedRow
          id="popular"
          title="Popular this week"
          subline="Most time played in the last 7 days"
          games={popular}
        />
      ) : null}
    </div>
  );
}
