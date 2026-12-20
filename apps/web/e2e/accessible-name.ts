import type { Locator } from '@playwright/test';

export async function linkName(link: Locator): Promise<string> {
  const [line = ''] = (await link.ariaSnapshot()).split('\n');
  const key = line.slice('- '.length).replace(/:$/, '');
  const unquoted = key.startsWith("'") ? key.slice(1, -1).replaceAll("''", "'") : key;
  return JSON.parse(unquoted.slice('link '.length)) as string;
}
