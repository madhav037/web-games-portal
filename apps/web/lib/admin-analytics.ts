import type { AdminAnalyticsDay, AnalyticsRange } from '@wgp/api-contract/admin';

export const analyticsRanges: AnalyticsRange[] = [7, 30, 90];

export type AnalyticsMetric = Exclude<keyof AdminAnalyticsDay, 'date'>;

type MetricDay<M extends string> = { date: string } & Record<M, number | null>;

export function analyticsRange(value: string | string[] | undefined): AnalyticsRange {
  const first = Array.isArray(value) ? value[0] : value;
  return analyticsRanges.find((range) => String(range) === first) ?? 7;
}

export const dayLabel = (date: string): string =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function rangeTotal<M extends string>(days: MetricDay<M>[], metric: M) {
  const measured = days.filter((day) => day[metric] !== null);
  return {
    sum: measured.reduce((sum, day) => sum + (day[metric] ?? 0), 0),
    measured: measured.length,
    from: measured[0]?.date ?? null,
  };
}

export function measuredNote<M extends string>(days: MetricDay<M>[], metric: M): string {
  const { measured, from } = rangeTotal(days, metric);
  if (measured === days.length) return '';
  if (!from) return 'Not measured in this range';
  return `Measured from ${dayLabel(from)} (${measured} of ${days.length} days)`;
}

export function totalNote<M extends string>(days: MetricDay<M>[], metric: M): string {
  const { measured, from } = rangeTotal(days, metric);
  if (measured === days.length) return '';
  if (!from) return 'not measured';
  return from === days[0]?.date ? `${measured} of ${days.length} days` : `from ${dayLabel(from)}`;
}

export function notMeasuredRuns<M extends string>(days: MetricDay<M>[], metric: M) {
  const runs: { start: number; length: number }[] = [];
  days.forEach((day, index) => {
    if (day[metric] !== null) return;
    const last = runs.at(-1);
    if (last && last.start + last.length === index) last.length += 1;
    else runs.push({ start: index, length: 1 });
  });
  return runs;
}

export const formatCount = (count: number): string => count.toLocaleString('en-US');
