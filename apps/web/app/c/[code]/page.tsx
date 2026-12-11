import type { Metadata } from 'next';
import { ChallengeRibbon } from '../../../components/game/challenge-ribbon';
import { GameView, similarCount } from '../../../components/game/game-view';
import { thumbnailAt } from '../../../components/ui/game-tile';
import {
  getChallengeOrNotFound,
  getGameOrNotFound,
  listSimilarGamesOrNone,
} from '../../../lib/games';
import { gamePath } from '../../../lib/game-path';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ code: string }> };

async function loadChallengedGame(code: string) {
  const challenge = await getChallengeOrNotFound(code);
  return { challenge, game: await getGameOrNotFound(challenge.gameSlug) };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { game } = await loadChallengedGame((await params).code);
  return pageMetadata({
    path: gamePath(game.slug),
    title: `Play ${game.title} with me`,
    description: `A friend wants you to play ${game.title}, free in your browser on ${siteName}.`,
    image: thumbnailAt(game.thumbnailUrl, 1200),
    indexable: false,
  });
}

export default async function ChallengePage({ params }: Params) {
  const { challenge, game } = await loadChallengedGame((await params).code);
  const similar = await listSimilarGamesOrNone(game.slug, similarCount);
  return (
    <GameView
      game={game}
      similar={similar}
      banner={<ChallengeRibbon code={challenge.code} message={challenge.message} />}
    />
  );
}
