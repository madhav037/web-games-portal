'use client';

import { ApiError, type Game } from '@wgp/api-contract';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { forgetSignedIn, readSignedInLetter, subscribeToSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { RecentGamesGrid } from '../discovery/recent-games-grid';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { EmptyState } from '../ui/empty-state';
import { GameGrid, GameGridSkeleton } from '../ui/game-grid';
import { SectionHeading } from '../ui/section-heading';

const signedInSnapshot = () => readSignedInLetter(deviceStorage()) !== null;

function SignInCard() {
  const signIn = useSignInSheet();
  return (
    <section aria-labelledby="library-sign-in">
      <Card className="flex! flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex-[1_1_280px]">
          <h2 id="library-sign-in" className="text-display-md">
            Keep your games on every device
          </h2>
          <p className="mt-1.5">
            Sign in to save Favorites and see Recently played on your phone and laptop. Free, no
            password.
          </p>
        </div>
        <Button variant="ink" onClick={() => signIn.open()}>
          Sign in
        </Button>
      </Card>
      {signIn.sheet}
    </section>
  );
}

type Favorites = { name: 'loading' } | { name: 'ready'; games: Game[] } | { name: 'failed' };

function FavoritesSection() {
  const signedIn = useSyncExternalStore(subscribeToSignedIn, signedInSnapshot, () => false);
  const [favorites, setFavorites] = useState<Favorites>({ name: 'loading' });

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .getLibrary()
      .then(({ favorites: games }) => setFavorites({ name: 'ready', games }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
          return forgetSignedIn(deviceStorage());
        }
        setFavorites({ name: 'failed' });
      });
    return () => controller.abort();
  }, [signedIn]);

  return (
    <section aria-labelledby="favorites" className="grid gap-4">
      <SectionHeading id="favorites">Favorites</SectionHeading>
      {favorites.name === 'loading' ? (
        <div aria-busy="true">
          <GameGridSkeleton />
        </div>
      ) : null}
      {favorites.name === 'ready' && favorites.games.length > 0 ? (
        <GameGrid games={favorites.games} />
      ) : null}
      {favorites.name === 'ready' && favorites.games.length === 0 ? (
        <EmptyState title="No Favorites yet">Tap the heart on any Game to keep it here.</EmptyState>
      ) : null}
      {favorites.name === 'failed' ? (
        <p role="status" className="rounded-md bg-panel p-3.5 text-sm font-bold">
          Couldn&apos;t load your Favorites right now, try again.
        </p>
      ) : null}
    </section>
  );
}

export function LibraryView() {
  return (
    <div className="grid gap-8">
      <div className="[html[data-signed-in]_&]:hidden">
        <SignInCard />
      </div>
      <div className="hidden [html[data-signed-in]_&]:block">
        <FavoritesSection />
      </div>
      <section aria-labelledby="recently-played" className="grid gap-4">
        <SectionHeading id="recently-played">Recently played</SectionHeading>
        <RecentGamesGrid />
      </section>
    </div>
  );
}
