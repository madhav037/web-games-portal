import type { SimilarGame } from '@wgp/api-contract';
import { useEffect, useState } from 'react';
import { browserInstallState, type InstallOfferKind, installOffer } from '../../lib/install-offer';
import { deviceStorage } from '../../lib/recent-games';
import { Button } from '../ui/button';
import { GameTile } from '../ui/game-tile';
import { closeSheet, Sheet } from '../ui/sheet';
import type { InstallOffer } from './install-offer';

const pickSizes = '(min-width: 768px) 180px, 30vw';

export function WhatNextSheet({
  games,
  onBackToGame,
}: {
  games: SimilarGame[];
  onBackToGame: () => void;
}) {
  const [offer, setOffer] = useState<{ Offer: typeof InstallOffer; kind: InstallOfferKind }>();

  useEffect(() => {
    const kind = installOffer(deviceStorage(), browserInstallState());
    if (!kind) return;
    import('./install-offer')
      .then(({ InstallOffer: Offer }) => setOffer({ Offer, kind }))
      .catch((error: unknown) => console.warn('The install offer did not load', error));
  }, []);

  return (
    <Sheet titleId="what-next-title" title="Nice one! Up next" onClose={onBackToGame}>
      <ul className="my-3.5 grid grid-cols-3 gap-2.5 md:my-4 md:gap-3.5">
        {games.slice(0, 3).map((game) => (
          <li key={game.slug}>
            <GameTile game={game} look="square" sizes={pickSizes} />
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={closeSheet}>
          Back to the game
        </Button>
        <Button variant="outline" href="/">
          Home
        </Button>
      </div>
      {offer ? <offer.Offer kind={offer.kind} /> : null}
    </Sheet>
  );
}
