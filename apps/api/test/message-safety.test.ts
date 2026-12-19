import { describe, expect, it } from 'vitest';
import { checkMessage, cleanText, isSafeChatName } from '../src/modules/rooms/message-safety.js';

describe('checkMessage', () => {
  it.each([
    ['https://example.com', 'link'],
    ['go to HTTP://cheats.example', 'link'],
    ['ftp://files', 'link'],
    ['join me on discord://invite', 'link'],
    ['www.blockblast', 'link'],
    ['come play at WWW.blockblast.io', 'link'],
    ['blockblast.io', 'link'],
    ['try coolgames.com now', 'link'],
    ['my-site.net', 'link'],
    ['free robux at robux.gg!', 'link'],
    ['coolgames.COM', 'link'],
    ['leo@example.com', 'contact'],
    ['mail me: leo.smith+games@mail.co.uk', 'contact'],
    ['mailto:leo', 'contact'],
    ['call 5551234567', 'contact'],
    ['555 123 4567', 'contact'],
    ['(555) 123-4567', 'contact'],
    ['+1 555.123.4567', 'contact'],
    ['5 5 5 1 2 3 4', 'contact'],
    ['５５５１２３４５', 'contact'],
    ['data:image/png;base64,iVBORw0KGgo=', 'image'],
    ['DATA:text/html,hi', 'image'],
    ['look at cat.png', 'image'],
    ['me.JPEG', 'image'],
    ['funny.gif lol', 'image'],
    ['art.webp', 'image'],
  ] as const)('refuses %j as %s', (text, reason) => {
    expect(checkMessage(text)).toEqual({ refused: reason });
  });

  it.each([
    'gg',
    'I scored 3.5 stars',
    'meet at 10:30',
    'level 12 took 4.25 seconds',
    'my best is 999999',
    '1-0 to me, rematch?',
    'that was 50/50',
    'lol...ok.',
    'wait.what',
    'i.e. the blue one',
    'U.S. team wins',
    'email me later',
    'nice @Leo',
    'see you at 3pm',
    'png files are fine to talk about',
    'class assessment in Scunthorpe',
    'what a title',
    '😀 👨‍👩‍👧 🎮',
  ])('passes %j unchanged', (text) => {
    expect(checkMessage(text)).toEqual({ body: text });
  });

  it.each([
    ['what the fuck', 'what the ****'],
    ['sh1t happens', '**** happens'],
    ['ShIt', '****'],
    ['fuuuuck this', expect.stringMatching(/^\*+ this$/)],
    ['you bitch', 'you *****'],
    ['f.u.c.k off', '******* off'],
    ['f u c k', '*******'],
    ['s_h_i_t', '*******'],
  ])('masks %j', (text, masked) => {
    expect(checkMessage(text)).toEqual({ body: masked });
  });

  it('refuses before it masks, so a refused message reports its reason', () => {
    expect(checkMessage('fuck www.x.com')).toEqual({ refused: 'link' });
  });
});

describe('cleanText', () => {
  it('removes control and invisible format characters, keeps emoji joiners, and trims', () => {
    expect(cleanText('  hi\u0007 there\u0000\n ')).toBe('hi there');
    expect(cleanText('w\u200bw\u200bw.x.com')).toBe('www.x.com');
    expect(cleanText('👨‍👩‍👧')).toBe('👨‍👩‍👧');
    expect(cleanText('\u0007\u0008')).toBe('');
  });

  it('leaves anything that is not a string alone for the validator', () => {
    expect(cleanText(42)).toBe(42);
  });
});

describe('isSafeChatName', () => {
  it.each(['Leo', 'Leo_the-2nd', 'Player 7', 'Mia 2026'])('accepts %j', (name) => {
    expect(isSafeChatName(name)).toBe(true);
  });

  it.each(['Shit Head', 'fuckface', 'B1tch', 'Leo 5551234567', 'call 555 1234', 'leo@x.com'])(
    'refuses %j',
    (name) => {
      expect(isSafeChatName(name)).toBe(false);
    },
  );
});
