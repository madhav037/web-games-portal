'use client';

import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { refreshLibrary } from '../../lib/library-mirror';
import { signedInOnDevice, useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { RecentGamesGrid } from '../discovery/recent-games-grid';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { GameGrid, GameGridSkeleton } from '../ui/game-grid';

function SignInCard() {
  const signIn = useSignInSheet();
  return (
    <section
      aria-labelledby="library-sign-in"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl p-5 sun-surface md:px-7"
    >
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
      {signIn.sheet}
    </section>
  );
}

type Favorites = { name: 'loading' } | { name: 'ready'; games: Game[] } | { name: 'failed' };

function FavoritesSection() {
  const signedIn = useSignedIn();
  const [favorites, setFavorites] = useState<Favorites>({ name: 'loading' });

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    refreshLibrary(controller.signal)
      .then(({ favorites: games }) => setFavorites({ name: 'ready', games }))
      .catch(() => {
        if (!controller.signal.aborted && signedInOnDevice()) setFavorites({ name: 'failed' });
      });
    return () => controller.abort();
  }, [signedIn]);

  return (
    <section aria-label="Favorites">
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

const tabs = [
  { name: 'recent', label: 'Recently played', href: '/library' },
  { name: 'favorites', label: 'Favorites', href: '/library?tab=favorites' },
] as const;

type Tab = (typeof tabs)[number]['name'];

export function LibraryView() {
  return (
    <LibraryTabs tab={useSearchParams().get('tab') === 'favorites' ? 'favorites' : 'recent'} />
  );
}

export function LibraryTabs({ tab }: { tab: Tab }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="text-display-xl">Library</h1>
        <nav aria-label="Library lists" className="flex gap-1 rounded-full bg-skeleton p-1">
          {tabs.map(({ name, label, href }) => (
            <Link
              key={name}
              href={href}
              aria-current={tab === name ? 'page' : undefined}
              className="inline-flex min-h-11 items-center rounded-full px-4.5 font-display font-bold whitespace-nowrap aria-[current=page]:bg-bar aria-[current=page]:text-white"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="grid gap-4">
        <div className="[html[data-signed-in]_&]:hidden">
          <SignInCard />
        </div>
        {tab === 'favorites' ? (
          <div className="hidden [html[data-signed-in]_&]:block">
            <FavoritesSection />
          </div>
        ) : (
          <section aria-label="Recently played">
            <RecentGamesGrid />
          </section>
        )}
      </div>
    </>
  );
}
