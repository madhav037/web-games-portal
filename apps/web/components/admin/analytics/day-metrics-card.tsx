import type { AdminAnalyticsDay } from '@wgp/api-contract/admin';
import type { ReactNode } from 'react';
import type { AnalyticsMetric } from '../../../lib/admin-analytics';
import { Card } from '../../ui/card';
import { BarLegend } from './bar-legend';
import { DayBars } from './day-bars';
import { DayTable } from './day-table';

export function DayMetricsCard({
  id,
  title,
  caption,
  days,
  metrics,
  empty,
}: {
  id: string;
  title: string;
  caption: string;
  days: AdminAnalyticsDay[];
  metrics: { metric: AnalyticsMetric; label: string }[];
  empty?: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <Card>
        <h2 id={id} className="text-display-sm">
          {title}
        </h2>
        {empty ?? (
          <>
            <BarLegend />
            {metrics.map(({ metric, label }) => (
              <DayBars key={metric} days={days} metric={metric} label={label} />
            ))}
            <DayTable caption={caption} days={days} columns={metrics} />
          </>
        )}
      </Card>
    </section>
  );
}
