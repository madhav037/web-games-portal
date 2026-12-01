import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { iconNames } from '../components/ui/icon';
import { categoryLooks } from './categories';

const stylesheet = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const onBrand = /--color-on-brand:\s*(#[0-9a-f]{6});/i.exec(stylesheet)?.[1];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('the Category registry', () => {
  it('reads the on-brand colour from the token stylesheet', () => {
    expect(onBrand).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('measures contrast the WCAG way', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it.each(Object.entries(categoryLooks))(
    'gives %s a colour with at least 4.5:1 contrast against on-brand text',
    (_slug, { colour }) => {
      expect(contrast(colour, onBrand ?? '')).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(Object.entries(categoryLooks))(
    'gives %s an icon the Icon component knows',
    (_slug, { icon }) => {
      expect(iconNames).toContain(icon);
    },
  );
});
