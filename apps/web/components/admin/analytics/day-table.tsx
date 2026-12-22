import type { AdminAnalyticsDay } from '@wgp/api-contract/admin';
import { type AnalyticsMetric, dayLabel, formatCount } from '../../../lib/admin-analytics';

export function DayTable({
  caption,
  days,
  columns,
}: {
  caption: string;
  days: AdminAnalyticsDay[];
  columns: { metric: AnalyticsMetric; label: string }[];
}) {
  const today = days.at(-1)?.date;
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-extrabold text-soft underline underline-offset-3">
        Show table
      </summary>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="pb-1.5 text-left text-sm font-extrabold">{caption}</caption>
          <thead>
            <tr className="border-b-line border-ink text-left text-xs font-extrabold text-soft">
              <th scope="col" className="p-2">
                Day
              </th>
              {columns.map(({ metric, label }) => (
                <th key={metric} scope="col" className="p-2 text-right">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.toReversed().map((day) => (
              <tr key={day.date} className="border-b border-skeleton">
                <th scope="row" className="p-2 text-left font-extrabold">
                  <time dateTime={day.date}>{dayLabel(day.date)}</time>
                  {day.date === today ? ' (today, so far)' : ''}
                </th>
                {columns.map(({ metric }) => {
                  const value = day[metric];
                  return value === null ? (
                    <td key={metric} className="p-2 text-right text-xs text-soft italic">
                      not measured
                    </td>
                  ) : (
                    <td key={metric} className="p-2 text-right whitespace-nowrap tabular-nums">
                      {formatCount(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
