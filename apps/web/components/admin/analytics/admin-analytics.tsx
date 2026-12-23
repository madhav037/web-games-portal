'use client';

import type { AdminAnalyticsDay, AnalyticsRange } from '@wgp/api-contract/admin';
import { useEffect, useState } from 'react';
import { adminApi } from '../../../lib/admin';
import {
  type AnalyticsMetric,
  analyticsRanges,
  dayLabel,
  formatCount,
  rangeTotal,
} from '../../../lib/admin-analytics';
import { Card } from '../../ui/card';
import { EmptyState } from '../../ui/empty-state';
import { SegmentLinks } from '../../ui/segment-links';
import { useAdminRefusal } from '../admin-shell';
import { AdminSkeleton, Retry } from '../admin-states';
import { adminAnalyticsMarker } from './admin-analytics-marker';
import { AnalyticsGames } from './analytics-games';
import { BandHeading } from './band-heading';
import { BarLegend } from './bar-legend';
import { type Tone, toneEdge } from './chart-marks';
import { DayBars } from './day-bars';
import { DayMetricsCard } from './day-metrics-card';
import { DayTable } from './day-table';
import { Ga4Card } from './ga4-card';
import { ReportsWaiting } from './reports-waiting';

const playMetrics: { metric: AnalyticsMetric; label: string }[] = [
  { metric: 'plays', label: 'Plays' },
  { metric: 'minutes', label: 'Minutes played' },
];

const accountMetrics: { metric: AnalyticsMetric; label: string }[] = [
  { metric: 'newAccounts', label: 'New Accounts' },
  { metric: 'likes', label: 'Likes' },
  { metric: 'dislikes', label: 'Dislikes' },
];

const roomMetrics: { metric: AnalyticsMetric; label: string }[] = [
  { metric: 'roomsCreated', label: 'Rooms created' },
  { metric: 'messagesSent', label: 'Messages sent' },
  { metric: 'voiceJoins', label: 'Voice joins' },
  { metric: 'voiceMinutes', label: 'Voice minutes' },
];

const swipeMetrics: { metric: AnalyticsMetric; label: string; within: AnalyticsMetric }[] = [
  { metric: 'swipePlays', label: 'Swipe feed Plays', within: 'plays' },
  { metric: 'swipeMinutes', label: 'Swipe feed minutes', within: 'minutes' },
];

const totalGroups: { tone: Tone; metrics: { metric: AnalyticsMetric; label: string }[] }[] = [
  { tone: 'sun', metrics: playMetrics },
  { tone: 'cobalt', metrics: accountMetrics },
  { tone: 'safe', metrics: roomMetrics },
  { tone: 'tomato', metrics: swipeMetrics },
];

type Daily = AdminAnalyticsDay[] | 'loading' | 'failed';

export function AdminAnalytics({ range }: { range: AnalyticsRange }) {
  const refused = useAdminRefusal();
  const [daily, setDaily] = useState<Daily>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setDaily('loading');
    adminApi(controller.signal)
      .getAdminAnalyticsDaily(range)
      .then(({ data }) => setDaily(data.days))
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !refused(error)) setDaily('failed');
      });
    return () => controller.abort();
  }, [range, attempt, refused]);

  const first = typeof daily === 'string' ? undefined : daily[0]?.date;
  const today = typeof daily === 'string' ? undefined : daily.at(-1)?.date;

  return (
    <main data-admin-analytics={adminAnalyticsMarker}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1.5">
          <h1 className="text-display-lg">Analytics</h1>
          <p className="text-sm font-bold text-soft">
            Last {range} days{first && today ? `, ${dayLabel(first)} to ${dayLabel(today)}` : ''}{' '}
            (UTC). Today counts so far; numbers refresh every 5 minutes.
          </p>
        </div>
        <SegmentLinks
          label="Range"
          links={analyticsRanges.map((days) => ({
            href: `/admin/analytics?days=${days}`,
            text: `${days} days`,
            current: days === range,
          }))}
        />
      </div>
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <ReportsWaiting />
        <Ga4Card />
      </div>
      {daily === 'loading' ? (
        <AdminSkeleton />
      ) : daily === 'failed' ? (
        <Retry titleAs="h2" onRetry={() => setAttempt((held) => held + 1)} />
      ) : (
        <div className="grid gap-4">
          <section aria-label="Totals for the range">
            <dl className="grid grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
              {totalGroups.map(({ tone, metrics }) =>
                metrics.map(({ metric, label }) => (
                  <RangeTotal key={metric} days={daily} metric={metric} label={label} tone={tone} />
                )),
              )}
            </dl>
          </section>
          <DayMetricsCard
            id="plays-heading"
            tone="sun"
            title="Plays and minutes played"
            caption="Plays and minutes played per day, newest first (UTC)"
            days={daily}
            metrics={playMetrics}
            empty={
              daily.some(({ plays }) => (plays ?? 0) > 0) ? undefined : (
                <EmptyState title="No Plays yet">
                  Plays show up here within 5 minutes of the first one.
                </EmptyState>
              )
            }
          />
          <DayMetricsCard
            id="accounts-heading"
            tone="cobalt"
            title="New Accounts and Ratings"
            caption="New Accounts, Likes and Dislikes per day, newest first (UTC)"
            days={daily}
            metrics={accountMetrics}
          />
          <DayMetricsCard
            id="rooms-heading"
            tone="safe"
            title="Rooms, messages and Voice"
            caption="Rooms created, messages sent and Voice use per day, newest first (UTC)"
            days={daily}
            metrics={roomMetrics}
          />
          <section aria-labelledby="swipe-heading">
            <Card>
              <BandHeading id="swipe-heading" tone="tomato" title="Swipe feed" />
              {daily.some(({ swipePlays }) => (swipePlays ?? 0) > 0) ? (
                <>
                  <BarLegend tone="tomato" series="Swipe feed" within="All Plays on the site" />
                  <div className="grid gap-4 md:grid-cols-2">
                    {swipeMetrics.map(({ metric, label, within }) => (
                      <DayBars
                        key={metric}
                        days={daily}
                        metric={metric}
                        label={`${label} beside the site total`}
                        tone="tomato"
                        within={within}
                      />
                    ))}
                  </div>
                  <DayTable
                    caption="Swipe feed Plays and minutes beside the site total, newest first (UTC)"
                    days={daily}
                    columns={[
                      { metric: 'swipePlays', label: 'Swipe feed Plays' },
                      { metric: 'plays', label: 'All Plays' },
                      { metric: 'swipeMinutes', label: 'Swipe feed minutes' },
                      { metric: 'minutes', label: 'All minutes played' },
                    ]}
                  />
                </>
              ) : (
                <EmptyState title="No Swipe feed Plays yet">
                  Plays started in the Swipe feed show up here within 5 minutes of the first one.
                </EmptyState>
              )}
            </Card>
          </section>
        </div>
      )}
      <AnalyticsGames range={range} />
    </main>
  );
}

function RangeTotal({
  days,
  metric,
  label,
  tone,
}: {
  days: AdminAnalyticsDay[];
  metric: AnalyticsMetric;
  label: string;
  tone: Tone;
}) {
  const { sum, measured, from } = rangeTotal(days, metric);
  const note = measured === days.length ? '' : from ? `from ${dayLabel(from)}` : 'not measured';
  return (
    <div
      className={`grid min-w-0 content-start gap-0.5 rounded-sm border-line border-ink bg-panel px-3 py-2.5 ${toneEdge[tone]}`}
    >
      <dt className="text-xs font-extrabold">{label}</dt>
      <dd className="font-display text-display-md font-bold wrap-anywhere">
        {measured ? formatCount(sum) : '–'}
      </dd>
      {note ? <dd className="text-xs font-bold text-soft">{note}</dd> : null}
    </div>
  );
}
