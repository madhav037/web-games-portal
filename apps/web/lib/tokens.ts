import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function tokenColour(name: string): string {
  const stylesheet = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
  const colour = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, 'i').exec(stylesheet)?.[1];
  if (!colour) throw new Error(`No colour token named ${name} in globals.css`);
  return colour;
}
