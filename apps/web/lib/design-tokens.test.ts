import { describe, expect, it } from 'vitest';
import { colourToken } from './design-tokens';

const stylesheet = `@theme {
  --color-ink: #17131f;
  --color-ink-soft: #4a4458;
}
@media (prefers-color-scheme: dark) {
  :root { --color-ink: #f6f1ff; }
}`;

describe('reading a colour token from the stylesheet', () => {
  it('reads the light theme value', () => {
    expect(colourToken(stylesheet, 'ink')).toBe('#17131f');
    expect(colourToken(stylesheet, 'ink-soft')).toBe('#4a4458');
  });

  it('refuses a token the stylesheet does not define', () => {
    expect(() => colourToken(stylesheet, 'tomato')).toThrow(/--color-tomato/);
  });
});
