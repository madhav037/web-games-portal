import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type WarmedPages = Record<string, string[]>;

const warmedPagesFile = join(tmpdir(), 'wgp-e2e-outage-warmed-pages.json');
export const signedInDeviceFile = join(tmpdir(), 'wgp-e2e-outage-signed-in-device.json');

export function catalogLinks(html: string): string[] {
  return [...html.matchAll(/href="(\/(?:game|category|tag)\/[^"?#]+)"/g)].map(
    ([, href]) => href ?? '',
  );
}

export function saveWarmedPages(pages: WarmedPages): Promise<void> {
  return writeFile(warmedPagesFile, JSON.stringify(pages));
}

export async function loadWarmedPages(): Promise<WarmedPages> {
  return JSON.parse(await readFile(warmedPagesFile, 'utf8')) as WarmedPages;
}
