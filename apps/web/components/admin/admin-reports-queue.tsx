'use client';

import type { AdminReportedGame } from '@wgp/api-contract/admin';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { adminApi, reportReasonLabel, timeAgo } from '../../lib/admin';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';
import { useAdminRefusal } from './admin-shell';
import { StatusPill } from './status-pill';
import { gameArt } from '../../lib/thumbnails';

type Queue = { games: AdminReportedGame[]; nextCursor: string | null };

export function AdminReportsQueue() {
  const refused = useAdminRefusal();
  const [queue, setQueue] = useState<Queue | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [busySlug, setBusySlug] = useState<string>();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const controller = new AbortController();
    setQueue('loading');
    adminApi(controller.signal)
      .listAdminReports()
      .then(({ data, meta }) => {
        setNow(new Date());
        setQueue({ games: data, nextCursor: meta.nextCursor });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !refused(error)) setQueue('failed');
      });
    return () => controller.abort();
  }, [attempt, refused]);

  const loadMore = async (current: Queue) => {
    if (!current.nextCursor) return;
    setFailure('');
    try {
      const { data, meta } = await adminApi().listAdminReports({ cursor: current.nextCursor });
      setQueue({ games: [...current.games, ...data], nextCursor: meta.nextCursor });
    } catch (error) {
      if (!refused(error)) setFailure('Couldn’t load more, try again.');
    }
  };

  const resolve = async (current: Queue, game: AdminReportedGame) => {
    setBusySlug(game.slug);
    setNotice('');
    setFailure('');
    try {
      await adminApi().resolveReports(game.slug);
      setQueue({ ...current, games: current.games.filter(({ slug }) => slug !== game.slug) });
      setNotice(`${game.title} resolved. A new report brings it back.`);
    } catch (error) {
      if (!refused(error)) setFailure(`Couldn’t mark ${game.title} resolved. Try again.`);
    } finally {
      setBusySlug(undefined);
    }
  };

  return (
    <main>
      <h1 className="mb-3 text-display-lg">Reports</h1>
      <p role="status" className="mb-3 empty:hidden text-sm font-bold">
        {notice}
      </p>
      {failure ? (
        <div className="mb-3">
          <ErrorLine>{failure}</ErrorLine>
        </div>
      ) : null}
      {queue === 'loading' ? (
        <AdminSkeleton />
      ) : queue === 'failed' ? (
        <Retry onRetry={() => setAttempt(attempt + 1)} />
      ) : queue.games.length === 0 ? (
        <EmptyState
          title="No open reports"
          titleAs="p"
          action={
            <Button variant="outline" size="sm" href="/admin/games">
              Go to Games
            </Button>
          }
        >
          New reports from Game pages show up here.
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-sm text-soft">Newest report first</p>
          <table className="w-full border-collapse text-sm">
            <thead className="max-md:sr-only">
              <tr className="border-b-line border-ink text-left text-xs font-extrabold text-soft">
                <th className="p-2">
                  <span className="sr-only">Thumbnail</span>
                </th>
                <th className="p-2">Game</th>
                <th className="p-2">Status</th>
                <th className="p-2">Open reports</th>
                <th className="p-2">Newest</th>
                <th className="p-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {queue.games.map((game) => {
                const newestAt = new Date(game.newestAt);
                return (
                  <tr
                    key={game.slug}
                    className="border-b border-skeleton align-top max-md:grid max-md:grid-cols-[auto_1fr] max-md:gap-x-3 max-md:py-2"
                  >
                    <td className="w-18 p-2 max-md:row-span-5 max-md:p-0">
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
                    <td className="p-2 max-md:p-0">
                      <Link
                        href={`/admin/games/${game.slug}`}
                        className="font-extrabold underline-offset-2 hover:underline"
                      >
                        {game.title}
                      </Link>
                    </td>
                    <td className="p-2 max-md:p-0 max-md:pt-1">
                      <StatusPill status={game.status} hiddenReason={game.hiddenReason} />
                    </td>
                    <td className="p-2 max-md:p-0 max-md:pt-1">
                      <ul aria-label="Open reports" className="flex flex-wrap gap-1.5">
                        {game.openReports.map(({ reason, count }) => (
                          <li
                            key={reason}
                            className="rounded-full border-2 border-skeleton px-2 text-xs font-bold whitespace-nowrap"
                          >
                            <b className="font-extrabold">{count}</b> {reportReasonLabel(reason)}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="p-2 text-xs text-soft max-md:p-0 max-md:pt-1">
                      <time dateTime={game.newestAt} title={newestAt.toLocaleString('en-US')}>
                        {timeAgo(newestAt, now)}
                      </time>
                    </td>
                    <td className="p-2 max-md:p-0 max-md:pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busySlug === game.slug}
                        onClick={() => resolve(queue, game)}
                        aria-label={`Mark resolved: ${game.title}`}
                      >
                        Mark resolved
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {queue.nextCursor ? (
            <div className="mt-4">
              <Button variant="outline" size="sm" onClick={() => loadMore(queue)}>
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
