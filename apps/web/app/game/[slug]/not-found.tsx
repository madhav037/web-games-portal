import { headers } from 'next/headers';
import { closeMatchCount, LostGame, pickCount } from '../../../components/errors/lost-game';
import { lostGameOf, pathHeader } from '../../../lib/game-path';
import { listPicksOrNone, randomGameOrNone, searchGamesOrNone } from '../../../lib/games';

export default async function GameNotFound() {
  const lost = lostGameOf((await headers()).get(pathHeader));
  const [matches, picks, surprise] = await Promise.all([
    searchGamesOrNone(lost.words, closeMatchCount),
    listPicksOrNone(pickCount),
    randomGameOrNone(),
  ]);
  return <LostGame lost={lost} matches={matches} picks={picks} surprise={surprise} />;
}
