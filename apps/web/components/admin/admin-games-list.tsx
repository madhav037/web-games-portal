'use client';

import type { AdminGame, GameStatus, ListAdminGamesQuery } from '@wgp/api-contract/admin';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { adminApi } from '../../lib/admin';
import { Button } from '../ui/button';
import { fieldClassName } from '../ui/field';
import { Icon } from '../ui/icon';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';
import { useAdminRefusal } from './admin-shell';
import { FlagPill, StatusPill, SwipeFeedMarker } from './status-pill';
import { gameArt } from '../../lib/thumbnails';

const statusFilters: { label: string; status?: GameStatus }[] = [
  { label: 'All' },
  { label: 'Active', status: 'active' },
  { label: 'Hidden', status: 'hidden' },
  { label: 'Broken', status: 'broken' },
];

const swipeFeedFilters: {
  label: string;
  value: NonNullable<ListAdminGamesQuery['swipeFeed']>;
}[] = [
  { label: 'Swipe: suggested', value: 'suggested' },
  { label: 'In swipe feed', value: 'approved' },
  { label: 'Turned down', value: 'declined' },
];

type Listing = { games: AdminGame[]; nextCursor: string | null };

export function AdminGamesList() {
  const refused = useAdminRefusal();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<GameStatus>();
  const [needsCheck, setNeedsCheck] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [sameScreen, setSameScreen] = useState(false);
  const [swipeFeed, setSwipeFeed] = useState<ListAdminGamesQuery['swipeFeed']>();
  const [listing, setListing] = useState<Listing | 'loading' | 'failed'>('loading');
  const [moreFailed, setMoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setListing('loading');
      adminApi(controller.signal)
        .listAdminGames({
          q: q.trim() || undefined,
          status,
          needsCheck: needsCheck || undefined,
          featured: featuredOnly || undefined,
          sameScreen: sameScreen || undefined,
          swipeFeed,
        })
        .then(({ data, meta }) => setListing({ games: data, nextCursor: meta.nextCursor }))
        .catch((error: unknown) => {
          if (!controller.signal.aborted && !refused(error)) setListing('failed');
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, status, needsCheck, featuredOnly, sameScreen, swipeFeed, attempt, refused]);

  const loadMore = async (current: Listing) => {
    if (!current.nextCursor) return;
    setMoreFailed(false);
    const query: ListAdminGamesQuery = {
      q: q.trim() || undefined,
      status,
      needsCheck: needsCheck || undefined,
      featured: featuredOnly || undefined,
      sameScreen: sameScreen || undefined,
      swipeFeed,
      cursor: current.nextCursor,
    };
    try {
      const { data, meta } = await adminApi().listAdminGames(query);
      setListing((held) =>
        held === current
          ? { games: [...current.games, ...data], nextCursor: meta.nextCursor }
          : held,
      );
    } catch (error) {
      if (!refused(error)) setMoreFailed(true);
    }
  };

  return (
    <main>
      <h1 className="mb-3 text-display-lg">Games</h1>
      <div role="search" className="mb-4 flex flex-wrap items-center gap-2.5">
        <label htmlFor="admin-games-q" className="sr-only">
          Search by title or slug
        </label>
        <input
          id="admin-games-q"
          type="search"
          placeholder="Search title or slug"
          className={`${fieldClassName} max-w-90 flex-[1_1_220px]`}
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        <div role="group" aria-label="Status" className="flex flex-wrap gap-1.5">
          {statusFilters.map((filter) => (
            <Button
              key={filter.label}
              variant={status === filter.status ? 'ink' : 'outline'}
              size="sm"
              aria-pressed={status === filter.status}
              onClick={() => setStatus(filter.status)}
            >
              {filter.label}
            </Button>
          ))}
        </div>
        <Button
          variant={needsCheck ? 'ink' : 'outline'}
          size="sm"
          aria-pressed={needsCheck}
          onClick={() => setNeedsCheck(!needsCheck)}
        >
          Fixed? Check it
        </Button>
        <Button
          variant={featuredOnly ? 'ink' : 'outline'}
          size="sm"
          aria-pressed={featuredOnly}
          onClick={() => setFeaturedOnly(!featuredOnly)}
        >
          <Icon name="star" size={16} />
          Featured
        </Button>
        <Button
          variant={sameScreen ? 'ink' : 'outline'}
          size="sm"
          aria-pressed={sameScreen}
          onClick={() => setSameScreen(!sameScreen)}
        >
          Same-screen 2-player
        </Button>
        {swipeFeedFilters.map((filter) => (
          <Button
            key={filter.value}
            variant={swipeFeed === filter.value ? 'ink' : 'outline'}
            size="sm"
            aria-pressed={swipeFeed === filter.value}
            onClick={() => setSwipeFeed(swipeFeed === filter.value ? undefined : filter.value)}
          >
            {filter.label}
          </Button>
        ))}
      </div>
      {listing === 'loading' ? (
        <AdminSkeleton />
      ) : listing === 'failed' ? (
        <Retry onRetry={() => setAttempt(attempt + 1)} />
      ) : listing.games.length === 0 ? (
        <p className="font-bold">No Games match. Try another title or slug, or other filters.</p>
      ) : (
        <>
          <table className="w-full border-collapse text-sm">
            <thead className="max-md:sr-only">
              <tr className="border-b-line border-ink text-left text-xs font-extrabold text-soft">
                <th className="p-2">
                  <span className="sr-only">Thumbnail</span>
                </th>
                <th className="p-2">Game</th>
                <th className="p-2">Status</th>
                <th className="p-2">
                  <span className="sr-only">Featured</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {listing.games.map((game) => (
                <tr key={game.slug} className="border-b border-skeleton hover:bg-panel">
                  <td className="w-18 p-2">
                    <img
                      {...gameArt(game)}
                      sizes="56px"
                      alt=""
                      width={56}
                      height={35}
                      loading="lazy"
                      className="aspect-16/10 w-14 rounded-sm bg-skeleton object-cover"
                    />
                  </td>
                  <td className="p-2">
                    <Link
                      href={`/admin/games/${game.slug}`}
                      className="font-extrabold underline-offset-2 hover:underline"
                    >
                      {game.title}
                    </Link>
                    <span className="block text-xs text-soft">{game.slug}</span>
                  </td>
                  <td className="p-2">
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <StatusPill
                        status={game.status}
                        hiddenReason={game.hiddenReason}
                        needsCheck={game.needsCheck}
                      />
                      {game.sameScreenTwoPlayer ? (
                        <FlagPill label="2P" title="Same-screen 2-player" />
                      ) : null}
                      <SwipeFeedMarker
                        approved={game.swipeFeedApproved}
                        suggested={game.swipeFeedSuggested}
                        turnedDownReason={game.swipeFeedTurnedDownReason}
                      />
                    </span>
                  </td>
                  <td className="w-10 p-2">
                    {game.featured ? (
                      <span title="Featured">
                        <Icon name="star" size={18} />
                        <span className="sr-only">Featured</span>
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {listing.nextCursor ? (
            <div className="mt-4 grid justify-items-start gap-2">
              <Button variant="outline" size="sm" onClick={() => loadMore(listing)}>
                Load more
              </Button>
              {moreFailed ? <ErrorLine>Couldn't load more, try again.</ErrorLine> : null}
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
