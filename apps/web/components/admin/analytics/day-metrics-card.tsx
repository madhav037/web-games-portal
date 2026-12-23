import type { AdminAnalyticsDay } from '@wgp/api-contract/admin';
import type { ReactNode } from 'react';
import type { AnalyticsMetric } from '../../../lib/admin-analytics';
import { Card } from '../../ui/card';
import { BandHeading } from './band-heading';
import { BarLegend } from './bar-legend';
import type { Tone } from './chart-marks';
import { DayBars } from './day-bars';
import { DayTable } from './day-table';

export function DayMetricsCard({
  id,
  title,
  caption,
  days,
  tone,
  metrics,
  empty,
}: {
  id: string;
  tone: Tone;
  title: string;
  caption: string;
  days: AdminAnalyticsDay[];
  metrics: { metric: AnalyticsMetric; label: string }[];
  empty?: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <Card>
        <BandHeading id={id} tone={tone} title={title} />
        {empty ?? (
          <>
            <BarLegend tone={tone} />
            {metrics.map(({ metric, label }) => (
              <DayBars key={metric} days={days} metric={metric} label={label} tone={tone} />
            ))}
            <DayTable caption={caption} days={days} columns={metrics} />
          </>
        )}
      </Card>
    </section>
  );
}
