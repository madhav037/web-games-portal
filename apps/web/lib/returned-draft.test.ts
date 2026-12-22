import { describe, expect, it } from 'vitest';
import { withReturned } from './returned-draft';

describe('a message that could not be sent, back in the box', () => {
  it('fills an empty box', () => {
    expect(withReturned('', 'see you at five')).toBe('see you at five');
  });

  it('goes before what was typed meanwhile', () => {
    expect(withReturned('and bring snacks', 'see you at five')).toBe(
      'see you at five and bring snacks',
    );
  });

  it('is added once, also when a key press reports the box after it was put back', () => {
    const once = withReturned('and', 'see you at five');

    expect(withReturned(`${once} b`, 'see you at five')).toBe(`${once} b`);
  });
});
