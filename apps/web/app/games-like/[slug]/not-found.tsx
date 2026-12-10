import { LostGamePage } from '../../../components/errors/lost-game-page';
import { isGamesLikeMissing } from '../../../lib/games';

export default function GamesLikeNotFound() {
  return <LostGamePage isMissing={isGamesLikeMissing} gameBar={false} />;
}
