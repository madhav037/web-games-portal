import type { SimilarGame } from '@wgp/api-contract';
import { useEffect, useRef, useState } from 'react';
import { browserInstallState, type InstallOfferKind, installOffer } from '../../lib/install-offer';
import { deviceStorage } from '../../lib/recent-games';
import { Button } from '../ui/button';
import { GameTile } from '../ui/game-tile';
import { Icon } from '../ui/icon';
import type { InstallOffer } from './install-offer';

const pickSizes = '(min-width: 768px) 180px, 30vw';

export function WhatNextSheet({
  games,
  onBackToGame,
}: {
  games: SimilarGame[];
  onBackToGame: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [offer, setOffer] = useState<{ Offer: typeof InstallOffer; kind: InstallOfferKind }>();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    const kind = installOffer(deviceStorage(), browserInstallState());
    if (!kind) return;
    import('./install-offer')
      .then(({ InstallOffer: Offer }) => setOffer({ Offer, kind }))
      .catch((error: unknown) => console.warn('The install offer did not load', error));
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="what-next-title"
      onClose={onBackToGame}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="m-0 mt-auto w-full max-w-none rounded-t-xl bg-ground p-0 text-ink shadow-float backdrop:bg-stage/50 motion-safe:animate-sheet-up md:m-auto md:w-[min(620px,calc(100%-32px))] md:rounded-xl"
    >
      <div className="px-4 pt-2.5 pb-5 md:px-6 md:pt-5 md:pb-6">
        <span
          aria-hidden="true"
          className="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-skeleton md:hidden"
        />
        <div className="flex items-center justify-between">
          <h2 id="what-next-title" className="text-display-md md:text-display-lg">
            Nice one! Up next
          </h2>
          <Button variant="icon" aria-label="Close" onClick={() => dialog.current?.close()}>
            <Icon name="close" size={22} />
          </Button>
        </div>
        <ul className="my-3.5 grid grid-cols-3 gap-2.5 md:my-4 md:gap-3.5">
          {games.slice(0, 3).map((game) => (
            <li key={game.slug}>
              <GameTile game={game} look="square" sizes={pickSizes} />
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            Back to the game
          </Button>
          <Button variant="outline" href="/">
            Home
          </Button>
        </div>
        {offer ? <offer.Offer kind={offer.kind} /> : null}
      </div>
    </dialog>
  );
}
