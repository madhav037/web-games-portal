import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { iconNames } from '../components/ui/icon';
import { listCategoriesOrNone } from './categories';
import { categoryLooks } from './category-looks';
import { colourToken } from './design-tokens';

const stylesheet = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const onBrand = colourToken(stylesheet, 'on-brand');
const tokenColours = [...stylesheet.matchAll(/--color-[a-z-]+:\s*(#[0-9a-f]{6});/gi)].map(
  ([, hex]) => hex?.toLowerCase(),
);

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
    'gives %s a colour with at least 5.5:1 contrast against on-brand text',
    (_slug, { colour }) => {
      expect(contrast(colour, onBrand)).toBeGreaterThanOrEqual(5.5);
    },
  );

  it('gives every Category its own colour, never a brand token', () => {
    const colours = Object.values(categoryLooks).map(({ colour }) => colour.toLowerCase());

    expect(new Set(colours).size).toBe(colours.length);
    expect(tokenColours).toContain('#ff4f2b');
    expect(colours.filter((colour) => tokenColours.includes(colour))).toEqual([]);
  });

  it.each(Object.entries(categoryLooks))(
    'gives %s an icon the Icon component knows',
    (_slug, { icon }) => {
      expect(iconNames).toContain(icon);
    },
  );
});

describe('listing Categories for the chip row', () => {
  const answerWith = (response: Response) => {
    vi.stubEnv('API_BASE_URL', 'http://api.test');
    vi.stubGlobal('fetch', async () => response);
  };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns the Categories the API lists', async () => {
    const categories = [{ slug: 'puzzle', name: 'Puzzle' }];
    answerWith(Response.json({ data: categories, meta: { nextCursor: null } }));

    expect(await listCategoriesOrNone()).toEqual(categories);
  });

  it('leaves out Categories this build has no look for', async () => {
    answerWith(
      Response.json({
        data: [
          { slug: 'puzzle', name: 'Puzzle' },
          { slug: 'horror', name: 'Horror' },
        ],
        meta: { nextCursor: null },
      }),
    );

    expect(await listCategoriesOrNone()).toEqual([{ slug: 'puzzle', name: 'Puzzle' }]);
  });

  it('returns no Categories and logs the failure when the API is down', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answerWith(new Response('upstream down', { status: 503 }));

    expect(await listCategoriesOrNone()).toEqual([]);
    expect(logError).toHaveBeenCalledOnce();
  });
});
