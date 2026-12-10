import { headers } from 'next/headers';
import { closeMatchCount, LostGame, pickCount } from '../../../components/errors/lost-game';
import { lostGameOf, pathHeader, slugOf } from '../../../lib/game-path';
import {
  isGameMissing,
  listPicksOrNone,
  randomGameOrNone,
  searchGamesOrNone,
} from '../../../lib/games';

export default async function GameNotFound() {
  const path = (await headers()).get(pathHeader);
  const slug = slugOf(path);
  if (slug && !(await isGameMissing(slug))) return null;
  const lost = lostGameOf(path);
  const [matches, picks, surprise] = await Promise.all([
    searchGamesOrNone(lost.words, closeMatchCount),
    listPicksOrNone(pickCount),
    randomGameOrNone(),
  ]);
  return <LostGame lost={lost} matches={matches} picks={picks} surprise={surprise} />;
}
