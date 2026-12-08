import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type WarmedPages = Record<string, string[]>;

const warmedPagesFile = join(tmpdir(), 'wgp-e2e-outage-warmed-pages.json');

export function catalogLinks(html: string): string[] {
  return [...html.matchAll(/href="(\/(?:game|category|tag)\/[^"?#]+)"/g)].map(
    ([, href]) => href ?? '',
  );
}

export function firstLink(html: string, kind: 'game' | 'category' | 'tag'): string {
  const link = catalogLinks(html).find((href) => href.startsWith(`/${kind}/`));
  if (!link) throw new Error(`the home page links no ${kind}`);
  return link;
}

export function saveWarmedPages(pages: WarmedPages): Promise<void> {
  return writeFile(warmedPagesFile, JSON.stringify(pages));
}

export async function loadWarmedPages(): Promise<WarmedPages> {
  return JSON.parse(await readFile(warmedPagesFile, 'utf8')) as WarmedPages;
}
