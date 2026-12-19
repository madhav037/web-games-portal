'use client';

import Link from 'next/link';
import { adminApi, chatReasonLabel, timeAgo } from '../../lib/admin';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';
import { ReasonCounts } from './reason-counts';
import { ChatAccessPill } from './status-pill';
import { useAdminQueue } from './use-admin-queue';

const fetchReportedAccounts = (cursor: string | undefined, signal?: AbortSignal) =>
  adminApi(signal).listAdminChatReports({ cursor });

export function AdminChatReportsQueue() {
  const { queue, now, failure, loadMore, retry } = useAdminQueue(fetchReportedAccounts);

  return (
    <main>
      <h1 className="mb-3 text-display-lg">Chat reports</h1>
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
        <EmptyState title="No open chat reports" titleAs="p">
          Reports from friend rooms show up here.
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-sm text-soft">Newest report first</p>
          <table className="w-full border-collapse text-sm">
            <thead className="max-md:sr-only">
              <tr className="border-b-line border-ink text-left text-xs font-extrabold text-soft">
                <th className="p-2">Chat name</th>
                <th className="p-2">Open reports</th>
                <th className="p-2">Strikes</th>
                <th className="p-2">Chat access</th>
                <th className="p-2">Newest</th>
              </tr>
            </thead>
            <tbody>
              {queue.items.map((account) => {
                const newestAt = new Date(account.newestAt);
                return (
                  <tr
                    key={account.memberId}
                    className="border-b border-skeleton align-top max-md:grid max-md:gap-1 max-md:py-2"
                  >
                    <td className="p-2 max-md:p-0">
                      <Link
                        href={`/admin/chat-reports/${account.memberId}`}
                        className="font-extrabold underline-offset-2 hover:underline"
                      >
                        {account.chatName ?? 'No chat name'}
                      </Link>
                    </td>
                    <td className="p-2 max-md:p-0">
                      <ReasonCounts counts={account.openReports} label={chatReasonLabel} />
                    </td>
                    <td className="p-2 max-md:p-0">
                      {account.strikes}
                      <span className="md:sr-only">
                        {account.strikes === 1 ? ' strike' : ' strikes'} in 180 days
                      </span>
                    </td>
                    <td className="p-2 max-md:p-0">
                      <ChatAccessPill access={account.chatAccess} />
                    </td>
                    <td className="p-2 text-xs text-soft max-md:p-0">
                      <time dateTime={account.newestAt} title={newestAt.toLocaleString('en-US')}>
                        {timeAgo(newestAt, now)}
                      </time>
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
