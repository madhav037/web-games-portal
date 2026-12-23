'use client';

import type { AdminAnalyticsWaiting } from '@wgp/api-contract/admin';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { adminApi, timeAgo } from '../../../lib/admin';
import { formatCount } from '../../../lib/admin-analytics';
import { Card } from '../../ui/card';
import { Icon, type IconName } from '../../ui/icon';
import { useAdminRefusal } from '../admin-shell';
import { AdminSkeleton, Retry } from '../admin-states';
import { BandHeading } from './band-heading';

type Waiting = AdminAnalyticsWaiting | 'loading' | 'failed';

export function ReportsWaiting() {
  const refused = useAdminRefusal();
  const [waiting, setWaiting] = useState<Waiting>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setWaiting('loading');
    adminApi(controller.signal)
      .getAdminAnalyticsWaiting()
      .then(setWaiting)
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !refused(error)) setWaiting('failed');
      });
    return () => controller.abort();
  }, [attempt, refused]);

  const now = new Date();
  return (
    <section aria-labelledby="waiting-heading">
      <Card className="h-full content-start">
        <BandHeading id="waiting-heading" tone="tomato" title="Reports waiting" />
        {waiting === 'loading' ? (
          <AdminSkeleton />
        ) : waiting === 'failed' ? (
          <Retry titleAs="h2" onRetry={() => setAttempt((held) => held + 1)} />
        ) : (
          <ul className="grid">
            <WaitingRow
              href="/admin/reports"
              icon="report"
              title="Game reports"
              count={waiting.openGameReports}
              oldestAt={waiting.oldestGameReportAt}
              now={now}
            />
            <WaitingRow
              href="/admin/chat-reports"
              icon="friends"
              title="Chat reports"
              count={waiting.openChatReports}
              oldestAt={waiting.oldestChatReportAt}
              now={now}
            />
          </ul>
        )}
      </Card>
    </section>
  );
}

function WaitingRow({
  href,
  icon,
  title,
  count,
  oldestAt,
  now,
}: {
  href: string;
  icon: IconName;
  title: string;
  count: number;
  oldestAt: string | null;
  now: Date;
}) {
  return (
    <li className="border-t border-skeleton first:border-t-0">
      <Link href={href} className="flex items-center gap-3 py-2.5 hover:underline">
        <Icon name={icon} size={20} />
        <span className="grid flex-1 gap-0.5">
          <span className="font-extrabold">{title}</span>
          <span className="text-xs font-bold text-soft">
            {oldestAt ? (
              <>
                Oldest came in{' '}
                <time dateTime={oldestAt} title={new Date(oldestAt).toLocaleString('en-US')}>
                  {timeAgo(new Date(oldestAt), now)}
                </time>
              </>
            ) : (
              'Nothing waiting'
            )}
          </span>
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold ${count ? 'bg-bar text-white' : 'bg-skeleton text-ink'}`}
        >
          {formatCount(count)}
          <span className="sr-only"> waiting</span>
        </span>
      </Link>
    </li>
  );
}
