export function firstLoadScripts(html: string): string[];
export function pageArguments(args: string[]): { path: string; gated: boolean }[];
export function firstLoadVerdict(page: {
  total: number;
  limit: number;
  gated: boolean;
}): 'ok' | 'OVER' | 'over (report only)';
