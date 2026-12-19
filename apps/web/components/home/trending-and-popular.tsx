import type { RankedGame } from '@wgp/api-contract';
import { countPlays } from '../../lib/games';
import { MosaicSection } from './mosaic-section';

const minimumRankedGames = 4;

const totalLine = (games: RankedGame[], days: number) =>
  `These games: ${countPlays(games.reduce((total, { plays }) => total + plays, 0))} in the last ${days} days`;

export function TrendingAndPopular({
  trending,
  popular,
  now,
}: {
  trending: RankedGame[];
  popular: RankedGame[];
  now: number;
}) {
  const showTrending = trending.length >= minimumRankedGames;
  const showPopular = popular.length >= minimumRankedGames;
  if (!showTrending && !showPopular) return null;
  return (
    <div className="mt-12 flex flex-wrap gap-10 md:mt-14">
      {showTrending ? (
        <MosaicSection
          id="trending"
          title="Trending"
          subline={totalLine(trending, 2)}
          games={trending}
          now={now}
        />
      ) : null}
      {showPopular ? (
        <MosaicSection
          id="popular"
          title="Popular this week"
          subline={totalLine(popular, 7)}
          games={popular}
          now={now}
        />
      ) : null}
    </div>
  );
}
