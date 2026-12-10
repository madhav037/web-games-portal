import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function tokenStylesheet(): string {
  return readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
}

export function tokenColour(name: string): string {
  const colours = new Map<string, string>();
  for (const [, token, hex] of tokenStylesheet().matchAll(
    /--color-([a-z-]+):\s*(#[0-9a-f]{6});/gi,
  )) {
    if (token && hex && !colours.has(token)) colours.set(token, hex);
  }
  const colour = colours.get(name);
  if (!colour) throw new Error(`No colour token named ${name} in globals.css`);
  return colour;
}
