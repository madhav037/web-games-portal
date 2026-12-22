'use client';

import type { AdminAnalyticsGame, AnalyticsRange } from '@wgp/api-contract/admin';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { adminApi } from '../../../lib/admin';
import { formatCount } from '../../../lib/admin-analytics';
import { Card } from '../../ui/card';
import { EmptyState } from '../../ui/empty-state';
import { useAdminRefusal } from '../admin-shell';
import { AdminSkeleton, Retry } from '../admin-states';
import { StatusPill } from '../status-pill';

type Games = { top: AdminAnalyticsGame[]; fewMinutes: AdminAnalyticsGame[] } | 'loading' | 'failed';

const lists = [
  {
    key: 'top',
    id: 'top-games-heading',
    title: 'Top Games',
    note: 'Most Plays in the range',
    empty: 'No Games played yet',
    emptyNote: 'Games show up here once they get Plays in this range.',
  },
  {
    key: 'fewMinutes',
    id: 'few-minutes-heading',
    title: 'Games with Plays but few minutes',
    note: 'Active, at least 50 Plays, under half a minute per Play: probably broken',
    empty: 'No Games with few minutes in this range',
    emptyNote: 'An active Game shows up here when its Plays last under half a minute.',
  },
] as const;

export function AnalyticsGames({ range }: { range: AnalyticsRange }) {
  const refused = useAdminRefusal();
  const [games, setGames] = useState<Games>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setGames('loading');
    adminApi(controller.signal)
      .getAdminAnalyticsGames(range)
      .then(setGames)
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !refused(error)) setGames('failed');
      });
    return () => controller.abort();
  }, [range, attempt, refused]);

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {lists.map(({ key, id, title, note, empty, emptyNote }) => (
        <section key={key} aria-labelledby={id}>
          <Card>
            <div className="grid gap-1">
              <h2 id={id} className="text-display-sm">
                {title}
              </h2>
              <p className="text-sm font-bold text-soft">{note}</p>
            </div>
            {games === 'loading' ? (
              <AdminSkeleton />
            ) : games === 'failed' ? (
              <Retry titleAs="h2" onRetry={() => setAttempt((held) => held + 1)} />
            ) : games[key].length === 0 ? (
              <EmptyState title={empty}>{emptyNote}</EmptyState>
            ) : (
              <GameTable caption={title} games={games[key]} />
            )}
          </Card>
        </section>
      ))}
    </div>
  );
}

function GameTable({ caption, games }: { caption: string; games: AdminAnalyticsGame[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-line border-ink text-left text-xs font-extrabold text-soft">
            <th scope="col" className="p-2">
              Game
            </th>
            <th scope="col" className="p-2">
              Status
            </th>
            <th scope="col" className="p-2 text-right">
              Plays
            </th>
            <th scope="col" className="p-2 text-right">
              Minutes
            </th>
            <th scope="col" className="p-2 text-right">
              Min per Play
            </th>
          </tr>
        </thead>
        <tbody>
          {games.map((game) => (
            <tr key={game.slug} className="border-b border-skeleton">
              <th scope="row" className="p-2 text-left">
                <Link
                  href={`/admin/games/${game.slug}`}
                  className="font-extrabold underline-offset-2 hover:underline"
                >
                  {game.title}
                </Link>
              </th>
              <td className="p-2">
                <StatusPill status={game.status} hiddenReason={null} />
              </td>
              <td className="p-2 text-right whitespace-nowrap tabular-nums">
                {formatCount(game.plays)}
              </td>
              <td className="p-2 text-right whitespace-nowrap tabular-nums">
                {formatCount(game.minutes)}
              </td>
              <td className="p-2 text-right whitespace-nowrap tabular-nums">
                {game.minutesPerPlay.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
