export const chatReportReasons = {
  bullying: 'Mean or bullying',
  sexual: 'Sexual or creepy',
  'personal-info': 'Asking for personal details or to meet',
  spam: 'Spam',
  'under-13': 'Seems under 13',
  other: 'Something else',
} as const;

export type ChatReportReasonKey = keyof typeof chatReportReasons;

export const chatReportReasonKeys = Object.keys(chatReportReasons) as ChatReportReasonKey[];

export const chatReportReasonList = chatReportReasonKeys.map((key) => ({
  key,
  text: chatReportReasons[key],
}));
