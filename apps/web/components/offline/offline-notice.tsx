'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { startAutoRetry } from '../../lib/auto-retry';
import { recentGames } from '../../lib/recent-games';
import { useDeviceList } from '../../lib/use-device-list';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { SectionHeading } from '../ui/section-heading';

const reload = () => window.location.reload();

export function OfflineNotice() {
  const games = useDeviceList(recentGames);

  useEffect(
    () =>
      startAutoRetry(reload, {
        window,
        document,
        visible: () => document.visibilityState === 'visible',
      }),
    [],
  );

  return (
    <>
      <EmptyState
        titleAs="h1"
        title="You're offline"
        action={
          <Button variant="ink" onClick={reload}>
            Try again
          </Button>
        }
      >
        Check your connection. This page reloads by itself when you are back online.
      </EmptyState>
      {games?.length ? (
        <section aria-labelledby="offline-recent" className="mt-8">
          <SectionHeading id="offline-recent">Recently played</SectionHeading>
          <ul className="mt-2">
            {games.map(({ slug, title }) => (
              <li key={slug}>
                <Link
                  href={`/game/${slug}`}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center font-bold underline"
                >
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
