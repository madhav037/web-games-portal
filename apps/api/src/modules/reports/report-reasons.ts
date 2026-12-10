import type { ReportReason } from '@wgp/db';

export const reportReasons = {
  'not-loading': 'The game doesn’t load',
  stuck: 'It freezes or gets stuck',
  'not-family-safe': 'It isn’t suitable for everyone',
  other: 'Something else',
} as const;

export type ReportReasonKey = keyof typeof reportReasons;

export const reportReasonKeys = Object.keys(reportReasons) as ReportReasonKey[];

export const reportReasonList = reportReasonKeys.map((key) => ({
  key,
  text: reportReasons[key],
}));

export const storedReportReason = {
  'not-loading': 'notLoading',
  stuck: 'stuck',
  'not-family-safe': 'notFamilySafe',
  other: 'other',
} as const satisfies Record<ReportReasonKey, ReportReason>;
