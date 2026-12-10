import { headers } from 'next/headers';
import { lostGameOf, pathHeader, slugOf } from '../../lib/game-path';
import { listPicksOrNone, randomGameOrNone, searchGamesOrNone } from '../../lib/games';
import { closeMatchCount, LostGame, pickCount } from './lost-game';

export async function LostGamePage({
  isMissing,
  gameBar,
}: {
  isMissing: (slug: string) => Promise<boolean>;
  gameBar: boolean;
}) {
  const path = (await headers()).get(pathHeader);
  const slug = slugOf(path);
  if (slug && !(await isMissing(slug))) return null;
  const lost = lostGameOf(path);
  const [matches, picks, surprise] = await Promise.all([
    searchGamesOrNone(lost.words, closeMatchCount),
    listPicksOrNone(pickCount),
    randomGameOrNone(),
  ]);
  return (
    <LostGame lost={lost} matches={matches} picks={picks} surprise={surprise} gameBar={gameBar} />
  );
}
