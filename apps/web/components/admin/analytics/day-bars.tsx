import type { AdminAnalyticsDay } from '@wgp/api-contract/admin';
import {
  type AnalyticsMetric,
  dayLabel,
  formatCount,
  measuredNote,
  notMeasuredRuns,
  rangeTotal,
} from '../../../lib/admin-analytics';
import {
  notMeasuredStripes,
  outlinedBar,
  soFarTag,
  type Tone,
  todayHatch,
  toneBar,
} from './chart-marks';

const denseFrom = 31;
const labelledShare = 0.22;

function withinTotal(days: AdminAnalyticsDay[], metric: AnalyticsMetric, within: AnalyticsMetric) {
  const sum = days.reduce((held, day) => held + (day[metric] === null ? 0 : (day[within] ?? 0)), 0);
  const share = sum ? Math.round((rangeTotal(days, metric).sum / sum) * 100) : 0;
  return `of ${formatCount(sum)} · ${share}%`;
}

export function DayBars({
  days,
  metric,
  label,
  tone,
  within,
}: {
  days: AdminAnalyticsDay[];
  metric: AnalyticsMetric;
  label: string;
  tone: Tone;
  within?: AnalyticsMetric;
}) {
  const count = days.length;
  const dense = count >= denseFrom;
  const height = (day: AdminAnalyticsDay) => (within ? day[within] : day[metric]) ?? 0;
  const busiest = Math.max(1, ...days.map(height));
  const note = measuredNote(days, metric);
  const first = days[0]?.date ?? '';
  const today = days.at(-1)?.date ?? '';

  return (
    <figure className="grid gap-1.5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-extrabold">{label}</span>
        <span className="font-display text-lg leading-none font-bold">
          {formatCount(rangeTotal(days, metric).sum)}
          {within ? (
            <span className="ml-1 font-sans text-xs font-bold text-soft">
              {withinTotal(days, metric, within)}
            </span>
          ) : null}
        </span>
      </figcaption>
      <div
        aria-hidden="true"
        className="relative h-24 border-b-line border-ink bg-[linear-gradient(var(--color-skeleton)_1px,transparent_1px)] bg-size-[100%_50%]"
      >
        <div className={`absolute inset-0 flex items-end ${dense ? 'gap-px' : 'gap-0.5'}`}>
          {days.map((day, index) => {
            const value = day[metric];
            if (value === null) return <div key={day.date} className="h-full flex-1" />;
            if (height(day) === 0) return <div key={day.date} className="h-0.5 flex-1 bg-soft" />;
            if (within)
              return (
                <div
                  key={day.date}
                  data-today={index === count - 1 || undefined}
                  className={`flex min-w-0 flex-1 items-end ${outlinedBar}`}
                  style={{ height: `${(height(day) / busiest) * 100}%` }}
                >
                  <i
                    className={`block w-full ${index === count - 1 ? todayHatch : toneBar[tone]}`}
                    style={{ height: `${(value / height(day)) * 100}%` }}
                  />
                </div>
              );
            return (
              <div
                key={day.date}
                data-today={index === count - 1 || undefined}
                className={`min-w-0 flex-1 ${index === count - 1 ? todayHatch : toneBar[tone]}`}
                style={{ height: `${(value / busiest) * 100}%` }}
              />
            );
          })}
        </div>
        {notMeasuredRuns(days, metric).map(({ start, length }) => (
          <div
            key={start}
            className={`absolute top-0 bottom-0 grid place-items-center overflow-hidden border-b-0 ${notMeasuredStripes}`}
            style={{ left: `${(start / count) * 100}%`, width: `${(length / count) * 100}%` }}
          >
            {length / count >= labelledShare ? (
              <span className="mx-0.5 rounded-full border-2 border-dashed border-soft bg-panel px-1.5 py-0.5 text-center text-xs leading-none font-extrabold text-soft">
                not measured
              </span>
            ) : null}
          </div>
        ))}
        {dense
          ? null
          : days.map((day, index) =>
              day[metric] !== null && height(day) === 0 ? (
                <span
                  key={day.date}
                  className="absolute bottom-1.5 -translate-x-1/2 text-xs leading-none font-extrabold text-soft"
                  style={{ left: `${((index + 0.5) / count) * 100}%` }}
                >
                  0
                </span>
              ) : null,
            )}
      </div>
      <div
        aria-hidden="true"
        className="flex items-center justify-between gap-2 text-xs font-bold text-soft"
      >
        <span>{dayLabel(first)}</span>
        <span className="inline-flex items-center gap-1">
          Today, {dayLabel(today)} <span className={soFarTag}>so far</span>
        </span>
      </div>
      {note ? (
        <p className="text-xs font-bold text-soft">
          {note}. Striped days are not measured, not zero.
        </p>
      ) : null}
    </figure>
  );
}
