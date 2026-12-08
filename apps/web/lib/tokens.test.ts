import { describe, expect, it } from 'vitest';
import { tokenColour } from './tokens';

describe('reading a colour token from globals.css', () => {
  it('reads the light theme value', () => {
    expect(tokenColour('tomato')).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('refuses a token the stylesheet does not define', () => {
    expect(() => tokenColour('no-such-token')).toThrow(/no-such-token/);
  });
});
