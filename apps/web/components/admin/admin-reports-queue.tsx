'use client';

import type { AdminReportedGame } from '@wgp/api-contract/admin';
import Link from 'next/link';
import { useState } from 'react';
import { adminApi, reportReasonLabel, timeAgo } from '../../lib/admin';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';
import { ReasonCounts } from './reason-counts';
import { StatusPill } from './status-pill';
import { useAdminQueue } from './use-admin-queue';
import { gameArt } from '../../lib/thumbnails';

const fetchReportedGames = (cursor: string | undefined, signal?: AbortSignal) =>
  adminApi(signal).listAdminReports({ cursor });

export function AdminReportsQueue() {
  const { queue, setQueue, now, failure, setFailure, loadMore, retry, refused } =
    useAdminQueue(fetchReportedGames);
  const [notice, setNotice] = useState('');
  const [busySlug, setBusySlug] = useState<string>();

  const resolve = async (game: AdminReportedGame) => {
    setBusySlug(game.slug);
    setNotice('');
    setFailure('');
    try {
      await adminApi().resolveReports(game.slug);
      setQueue((held) =>
        typeof held === 'object'
          ? { ...held, items: held.items.filter(({ slug }) => slug !== game.slug) }
          : held,
      );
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
        <Retry onRetry={retry} />
      ) : queue.items.length === 0 ? (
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
              {queue.items.map((game) => {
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
                      <ReasonCounts counts={game.openReports} label={reportReasonLabel} />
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
                        onClick={() => resolve(game)}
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
