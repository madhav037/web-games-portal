import { LostGamePage } from '../../../components/errors/lost-game-page';
import { isGameMissing } from '../../../lib/games';

export default function GameNotFound() {
  return <LostGamePage isMissing={isGameMissing} gameBar />;
}
