import { GameTopBar } from '../../../components/game/game-top-bar';
import { EmptyState } from '../../../components/ui/empty-state';

export default function GameNotFound() {
  return (
    <main className="page-container">
      <GameTopBar heading="Game not found" />
      <div className="mt-2">
        <EmptyState title="This game has left the arcade">
          This game does not exist or is no longer available.
        </EmptyState>
      </div>
    </main>
  );
}
