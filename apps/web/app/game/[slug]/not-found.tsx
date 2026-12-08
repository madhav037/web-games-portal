import { headers } from 'next/headers';
import { LostGame } from '../../../components/errors/lost-game';
import { loadOptional } from '../../../lib/api';
import { lostGameOf, pathHeader } from '../../../lib/game-path';
import { listPicksOrNone, randomGameOrNone } from '../../../lib/games';

const matchCount = 7;
const pickCount = 18;

export default async function GameNotFound() {
  const lost = lostGameOf((await headers()).get(pathHeader));
  const [matches, picks, surprise] = await Promise.all([
    lost.words
      ? loadOptional(
          'Close matches',
          async (api) => (await api.searchGames({ q: lost.words, limit: matchCount })).data,
        )
      : [],
    listPicksOrNone(pickCount),
    randomGameOrNone(),
  ]);
  return <LostGame lost={lost} matches={matches} picks={picks} surprise={surprise} />;
}
