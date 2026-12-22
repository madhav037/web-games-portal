import type { AdminAnalyticsDay } from '@wgp/api-contract/admin';
import type { AnalyticsMetric } from '../../../lib/admin-analytics';
import { Card } from '../../ui/card';
import { BarLegend } from './bar-legend';
import { DayBars } from './day-bars';
import { DayTable } from './day-table';

export const roomMetrics: { metric: AnalyticsMetric; label: string }[] = [
  { metric: 'roomsCreated', label: 'Rooms created' },
  { metric: 'messagesSent', label: 'Messages sent' },
  { metric: 'voiceJoins', label: 'Voice joins' },
  { metric: 'voiceMinutes', label: 'Voice minutes' },
];

export function RoomsCard({ days }: { days: AdminAnalyticsDay[] }) {
  return (
    <section aria-labelledby="rooms-heading">
      <Card>
        <h2 id="rooms-heading" className="text-display-sm">
          Rooms, messages and Voice
        </h2>
        <BarLegend />
        <div className="grid gap-4 md:grid-cols-2">
          {roomMetrics.map(({ metric, label }) => (
            <DayBars key={metric} days={days} metric={metric} label={label} />
          ))}
        </div>
        <DayTable
          caption="Rooms created, messages sent and Voice use per day, newest first (UTC)"
          days={days}
          columns={roomMetrics}
        />
      </Card>
    </section>
  );
}
