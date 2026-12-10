import type { SimilarGame } from '@wgp/api-contract';
import { GameTile } from '../ui/game-tile';

const quickPickSizes = '(min-width: 768px) 260px, 33vw';

export function QuickPicks({ picks, framed = false }: { picks: SimilarGame[]; framed?: boolean }) {
  return (
    <ul className="grid grid-cols-3 gap-2 md:gap-3.5">
      {picks.map((pick) => (
        <li
          key={pick.slug}
          className={framed ? 'overflow-hidden rounded-md border-line border-ink' : undefined}
        >
          <GameTile game={pick} look="quick" sizes={quickPickSizes} />
        </li>
      ))}
    </ul>
  );
}
