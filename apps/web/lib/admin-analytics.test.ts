import { describe, expect, it } from 'vitest';
import {
  analyticsRange,
  dayLabel,
  measuredNote,
  notMeasuredRuns,
  rangeTotal,
  totalNote,
} from './admin-analytics';

const days = [
  { date: '2026-12-16', plays: null },
  { date: '2026-12-17', plays: null },
  { date: '2026-12-18', plays: 4 },
  { date: '2026-12-19', plays: 0 },
  { date: '2026-12-20', plays: null },
  { date: '2026-12-21', plays: 1200 },
  { date: '2026-12-22', plays: 3 },
];

describe('admin analytics helpers', () => {
  it('reads 7, 30 or 90 days from the address and falls back to 7', () => {
    expect(analyticsRange('30')).toBe(30);
    expect(analyticsRange('90')).toBe(90);
    expect(analyticsRange('7')).toBe(7);
    expect(analyticsRange('8')).toBe(7);
    expect(analyticsRange(undefined)).toBe(7);
    expect(analyticsRange(['30', '90'])).toBe(30);
  });

  it('labels a UTC day as day and month', () => {
    expect(dayLabel('2026-12-01')).toBe('1 Dec');
  });

  it('adds the measured days only and says from which day', () => {
    expect(rangeTotal(days, 'plays')).toEqual({ sum: 1207, measured: 4, from: '2026-12-18' });
    expect(rangeTotal(days.slice(0, 2), 'plays')).toEqual({ sum: 0, measured: 0, from: null });
  });

  it('says how much of the range was measured', () => {
    expect(measuredNote(days, 'plays')).toBe('Measured from 18 Dec (4 of 7 days)');
    expect(measuredNote(days.slice(0, 2), 'plays')).toBe('Not measured in this range');
    expect(measuredNote(days.slice(2, 4), 'plays')).toBe('');
  });

  it('notes on a total tile where the gap is: before the first measured day, or later', () => {
    expect(totalNote(days, 'plays')).toBe('from 18 Dec');
    expect(totalNote(days.slice(2, 5), 'plays')).toBe('2 of 3 days');
    expect(totalNote(days.slice(0, 2), 'plays')).toBe('not measured');
    expect(totalNote(days.slice(2, 4), 'plays')).toBe('');
  });

  it('finds the runs of days not measured', () => {
    expect(notMeasuredRuns(days, 'plays')).toEqual([
      { start: 0, length: 2 },
      { start: 4, length: 1 },
    ]);
  });
});
