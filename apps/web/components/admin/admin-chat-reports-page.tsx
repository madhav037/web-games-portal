'use client';

import type { AdminAccountChatReports, AdminChatReport } from '@wgp/api-contract/admin';
import { ApiError } from '@wgp/api-contract/api-error';
import { useCallback, useEffect, useState } from 'react';
import { adminApi, chatReasonLabel, timeAgo } from '../../lib/admin';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { EmptyState } from '../ui/empty-state';
import { useAdminRefusal } from './admin-shell';
import { AdminSkeleton, Retry } from './admin-states';
import { ChatDecisionPanel, type Decision, useDecision } from './chat-decision-panel';

type Loaded = AdminAccountChatReports | 'loading' | 'failed' | 'missing';

const backToQueue = (
  <Button variant="outline" size="sm" href="/admin/chat-reports">
    Back to Chat reports
  </Button>
);

export function AdminChatReportsPage({ memberId }: { memberId: string }) {
  const refused = useAdminRefusal();
  const [account, setAccount] = useState<Loaded>('loading');
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const reload = useCallback(async () => {
    const loaded = await adminApi().getAdminChatReports(memberId);
    setNow(new Date());
    setAccount(loaded);
    return loaded;
  }, [memberId]);
  const decision = useDecision(reload);

  useEffect(() => {
    const controller = new AbortController();
    setAccount('loading');
    adminApi(controller.signal)
      .getAdminChatReports(memberId)
      .then((loaded) => {
        setNow(new Date());
        setAccount(loaded);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || refused(error)) return;
        setAccount(
          error instanceof ApiError && error.code === 'VALIDATION_FAILED' ? 'missing' : 'failed',
        );
      });
    return () => controller.abort();
  }, [memberId, attempt, refused]);

  if (account === 'loading') return <AdminSkeleton />;
  if (account === 'failed') return <Retry onRetry={() => setAttempt(attempt + 1)} />;
  if (account === 'missing') {
    return (
      <Card>
        <h1 className="text-display-md">No Account has that address</h1>
        <div>{backToQueue}</div>
      </Card>
    );
  }
  return (
    <main className="mx-auto grid max-w-300 gap-4 wrap-anywhere">
      <h1 className="text-display-lg">{account.chatName ?? 'No chat name'}</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <aside aria-label="Chat access and decisions" className="lg:sticky lg:top-3 lg:order-2">
          <ChatDecisionPanel account={account} decision={decision} />
        </aside>
        <div className="grid gap-4">
          {account.reports.length === 0 ? (
            <EmptyState title="No open reports" titleAs="p" action={backToQueue}>
              Reports about this Account that are still open show up here.
            </EmptyState>
          ) : (
            <>
              <p className="text-sm text-soft">
                {account.reports.length} open {account.reports.length === 1 ? 'report' : 'reports'},
                newest first
              </p>
              {account.reports.map((report) => (
                <ReportCard
                  key={report.id}
                  report={report}
                  now={now}
                  memberId={account.memberId}
                  decision={decision}
                />
              ))}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function ReportCard({
  report,
  now,
  memberId,
  decision,
}: {
  report: AdminChatReport;
  now: Date;
  memberId: string;
  decision: Decision;
}) {
  const createdAt = new Date(report.createdAt);
  return (
    <section aria-label={`${chatReasonLabel(report.reason)} report`}>
      <Card>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="rounded-full border-2 border-ink px-2 text-xs font-extrabold">
            {chatReasonLabel(report.reason)}
          </span>
          <span className="font-bold">{report.messageId ? 'A message' : 'The member'}</span>
          <span className="text-soft">
            {report.roomCode ? `in room ${report.roomCode}` : 'in a deleted room'} ·{' '}
            <time dateTime={report.createdAt} title={createdAt.toLocaleString('en-US')}>
              {timeAgo(createdAt, now)}
            </time>
          </span>
        </p>
        {report.evidence.length === 0 ? (
          <p className="text-sm text-soft">No messages were kept with this report.</p>
        ) : (
          <ol aria-label="Evidence, oldest first" className="grid gap-1.5">
            {report.evidence.map((line) => (
              <li
                key={line.messageId}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 rounded-md px-3 py-1.5 ${line.reported ? 'sun-surface' : 'bg-ground'}`}
              >
                <span className="text-xs font-bold">
                  {line.reported ? <span className="sr-only">Reported message: </span> : null}
                  {line.chatName || 'Player'}{' '}
                  <time dateTime={line.sentAt} className="font-normal text-soft">
                    {new Date(line.sentAt).toLocaleString('en-US')}
                  </time>
                </span>
                <span className="col-start-2 row-span-2 row-start-1">
                  {line.hidden ? (
                    <span className="text-xs font-extrabold">Hidden for everyone</span>
                  ) : line.memberId === memberId ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={decision.busy}
                      aria-label="Hide this message for everyone"
                      onClick={() =>
                        void decision.decide(
                          'Message hidden for everyone in the room.',
                          () => adminApi().hideChatMessage(line.messageId),
                          'That message is already gone from the room, so there’s nothing to hide.',
                        )
                      }
                    >
                      Hide
                    </Button>
                  ) : null}
                </span>
                <span className={`wrap-anywhere ${line.hidden ? 'text-soft line-through' : ''}`}>
                  {line.body}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </section>
  );
}
