import { describe, expect, it } from 'vitest';
import {
  isSwipeFeedSuggestion,
  swipeFeedChecks,
  type SwipeFeedFacts,
  swipeFeedRank,
} from '../src/swipe-feed.js';

const tapGame: SwipeFeedFacts = {
  feedName: 'Playgama',
  playsOnPhone: true,
  orientation: 'portrait',
  howToPlay: 'Collect three tiles in a row.',
  tags: ['clicker', 'casual'],
  hasTapGenre: false,
};

const gamepixGame: SwipeFeedFacts = {
  feedName: 'GamePix',
  playsOnPhone: true,
  orientation: 'portrait',
  howToPlay: null,
  tags: [],
  hasTapGenre: false,
};

describe('Swipe feed suggestion', () => {
  it('suggests a phone, portrait Game with a tap Tag and no clashing words, naming each rule', () => {
    expect(swipeFeedChecks(tapGame)).toEqual([
      { rule: 'phone', passed: true, match: null },
      { rule: 'orientation', passed: true, match: 'portrait' },
      { rule: 'noClashingControls', passed: true, match: null },
      { rule: 'tapTag', passed: true, match: 'clicker' },
    ]);
    expect(isSwipeFeedSuggestion(tapGame)).toBe(true);
  });

  it('suggests a Game whose how-to-play says tap or click, in any case or form, held either way', () => {
    const game: SwipeFeedFacts = {
      ...tapGame,
      orientation: 'both',
      tags: [],
      howToPlay: '🀄Tapping two tiles',
    };
    expect(swipeFeedChecks({ ...game, howToPlay: '- Tap or click on a tile' })).toContainEqual({
      rule: 'tapWords',
      passed: true,
      match: 'tap',
    });
    expect(isSwipeFeedSuggestion(game)).toBe(true);
    expect(isSwipeFeedSuggestion({ ...tapGame, tags: [], howToPlay: 'CLICK the cards' })).toBe(
      true,
    );
  });

  it.each([
    ['Swipe over letters to connect them', 'swipe'],
    ['Drag the blocks into place, tap to rotate', 'drag'],
    ['Use the arrow keys or WASD', 'arrow keys'],
    ['Tilt your phone', 'tilt'],
    ['Hold and move your finger to steer, tap to jump', 'hold and move'],
    ['Move with the joystick', 'joystick'],
    ['Sliding tiles', 'sliding'],
    ['Play with the keyboard', 'keyboard'],
  ])('does not suggest a Game whose how-to-play says %j', (howToPlay, word) => {
    const game = { ...tapGame, howToPlay };
    expect(swipeFeedChecks(game)).toContainEqual({
      rule: 'noClashingControls',
      passed: false,
      match: word,
    });
    expect(isSwipeFeedSuggestion(game)).toBe(false);
  });

  it('does not suggest a landscape-only or desktop-only Game', () => {
    expect(isSwipeFeedSuggestion({ ...tapGame, orientation: 'landscape' })).toBe(false);
    expect(isSwipeFeedSuggestion({ ...tapGame, playsOnPhone: false })).toBe(false);
    expect(swipeFeedChecks({ ...tapGame, orientation: 'landscape' })).toContainEqual({
      rule: 'orientation',
      passed: false,
      match: 'landscape',
    });
  });

  it('does not suggest a Game with neither a tap Tag nor tap words, and says both failed', () => {
    const game = { ...tapGame, tags: ['casual'], howToPlay: null };
    expect(swipeFeedChecks(game).slice(3)).toEqual([
      { rule: 'tapTag', passed: false, match: null },
      { rule: 'tapWords', passed: false, match: null },
    ]);
    expect(isSwipeFeedSuggestion(game)).toBe(false);
  });

  it('judges a GamePix Game by phone and orientation alone', () => {
    expect(swipeFeedChecks(gamepixGame)).toEqual([
      { rule: 'phone', passed: true, match: null },
      { rule: 'orientation', passed: true, match: 'portrait' },
    ]);
    expect(isSwipeFeedSuggestion(gamepixGame)).toBe(true);
    expect(isSwipeFeedSuggestion({ ...gamepixGame, orientation: 'landscape' })).toBe(false);
  });

  it.each(['arrow keys', 'WASD', 'keyboard'])(
    'keeps a phone Game whose text says %s when it also says tap or click',
    (word) => {
      const game = { ...tapGame, tags: [], howToPlay: `PC: ${word}. Phone: tap to jump.` };
      expect(swipeFeedChecks(game)).toContainEqual({
        rule: 'noClashingControls',
        passed: true,
        match: word.toLowerCase(),
      });
      expect(swipeFeedRank(game)).toBe(1);
      expect(swipeFeedRank({ ...game, howToPlay: `Click, or use the ${word}` })).toBe(1);
      expect(
        swipeFeedRank({ ...game, tags: ['clicker'], howToPlay: `Use the ${word}` }),
      ).toBeNull();
      expect(swipeFeedRank({ ...game, howToPlay: `${word}, tap or drag` })).toBeNull();
      expect(swipeFeedRank({ ...game, playsOnPhone: false })).toBeNull();
    },
  );

  it.each([
    'hold',
    'aim',
    'draw',
    'pull',
    'release',
    'connect',
    'rotate',
    'pinch',
    'zoom',
    'scroll',
    'steer',
    'move the cursor',
  ])('lowers a Game whose how-to-play says %j to rank 3 and names the word', (word) => {
    const game = { ...tapGame, howToPlay: `Tap, then ${word} to win` };
    expect(swipeFeedChecks(game)).toContainEqual({
      rule: 'noWeakerControls',
      passed: false,
      match: word,
    });
    expect(swipeFeedRank(game)).toBe(3);
    expect(swipeFeedRank({ ...game, orientation: 'both' })).toBe(3);
    expect(isSwipeFeedSuggestion(game)).toBe(true);
  });

  it('counts the idle or clicker genre as tap evidence when no Tag or word is', () => {
    const game = { ...tapGame, tags: [], hasTapGenre: true };
    expect(swipeFeedChecks(game).slice(3)).toEqual([
      { rule: 'tapGenre', passed: true, match: null },
    ]);
    expect(swipeFeedRank(game)).toBe(1);
    expect(swipeFeedRank({ ...game, howToPlay: null })).toBe(1);
    expect(swipeFeedRank({ ...game, howToPlay: 'Use the keyboard' })).toBeNull();
    expect(swipeFeedRank({ ...game, hasTapGenre: false })).toBeNull();
  });

  it('turns away a Game with the Tag swipe, even when its text says tap', () => {
    const game = { ...tapGame, tags: ['clicker', 'swipe'], howToPlay: 'Tap the tiles' };
    expect(swipeFeedChecks(game)).toContainEqual({
      rule: 'noClashingTag',
      passed: false,
      match: 'swipe',
    });
    expect(swipeFeedRank(game)).toBeNull();
  });
});

describe('Swipe feed rank', () => {
  it.each<[number | null, string, SwipeFeedFacts]>([
    [1, 'portrait with tap evidence', tapGame],
    [2, 'held either way with tap evidence', { ...tapGame, orientation: 'both' }],
    [3, 'tap evidence with a weaker word', { ...tapGame, howToPlay: 'Tap and hold' }],
    [4, 'upright from a Feed without controls data', gamepixGame],
    [5, 'no orientation from a Feed without controls data', { ...gamepixGame, orientation: null }],
    [5, 'no orientation with tap evidence', { ...tapGame, orientation: null }],
    [5, 'no orientation and a weaker word', { ...tapGame, orientation: null, howToPlay: 'Aim' }],
    [null, 'no orientation and no tap evidence', { ...tapGame, orientation: null, tags: [] }],
    [null, 'no orientation and a clash', { ...tapGame, orientation: null, howToPlay: 'Drag' }],
    [null, 'landscape only', { ...tapGame, orientation: 'landscape' }],
    [null, 'not on phones', { ...tapGame, playsOnPhone: false }],
    [null, 'a clashing word', { ...tapGame, howToPlay: 'Tap or swipe' }],
    [null, 'no tap evidence', { ...tapGame, tags: [] }],
  ])('is %s for %s', (rank, _, facts) => {
    expect(swipeFeedRank(facts)).toBe(rank);
    expect(isSwipeFeedSuggestion(facts)).toBe(rank !== null);
  });
});
