import { describe, expect, it } from 'vitest';
import { adPlacements } from './ad-placements';
import { adBreakpoints, adSizes, adSpaceNames } from './ad-sizes';

const iabSizes = ['300x250', '320x100', '300x600', '728x90', '970x250'];
const phoneWidth = 390;
const gutter = 16;
const smallestWidth = { md: 768, lg: 1024, xl: 1280 } as const;
const pageGutter = (viewport: number) => Math.max(viewport * 0.04, gutter);

describe('the ad space size table', () => {
  it('gives every placement an IAB size or none at every breakpoint', () => {
    for (const placement of adPlacements) {
      for (const breakpoint of adBreakpoints) {
        const size = adSizes[placement][breakpoint];
        if (size === 'none') continue;
        expect(iabSizes, `${placement} at ${breakpoint}`).toContain(`${size.width}x${size.height}`);
      }
    }
  });

  it('fits every phone size in 390 px minus the 16 px gutters', () => {
    for (const placement of adPlacements) {
      const size = adSizes[placement].phone;
      if (size !== 'none') expect(size.width).toBeLessThanOrEqual(phoneWidth - 2 * gutter);
    }
  });

  it('fits every wider size in the narrowest page of its breakpoint', () => {
    for (const placement of adPlacements) {
      for (const [breakpoint, viewport] of Object.entries(smallestWidth)) {
        const size = adSizes[placement][breakpoint as keyof typeof smallestWidth];
        if (size !== 'none') {
          expect(size.width, `${placement} at ${breakpoint}`).toBeLessThanOrEqual(
            viewport - 2 * pageGutter(viewport),
          );
        }
      }
    }
  });
});

describe('the ad space names', () => {
  it('names every placement differently, each starting with Advertisement', () => {
    const names = adPlacements.map((placement) => adSpaceNames[placement]);

    expect(new Set(names).size).toBe(adPlacements.length);
    for (const name of names) expect(name).toMatch(/^Advertisement /);
  });
});
