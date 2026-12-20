import { describe, expect, it } from 'vitest';
import { isSwipeFeedSuggestion, swipeFeedChecks, type SwipeFeedFacts } from '../src/swipe-feed.js';

const tapGame: SwipeFeedFacts = {
  feedName: 'Playgama',
  playsOnPhone: true,
  orientation: 'portrait',
  howToPlay: 'Collect three tiles in a row.',
  tags: ['clicker', 'casual'],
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

  it('does not suggest a landscape-only, desktop-only or unknown-orientation Game', () => {
    expect(isSwipeFeedSuggestion({ ...tapGame, orientation: 'landscape' })).toBe(false);
    expect(isSwipeFeedSuggestion({ ...tapGame, orientation: null })).toBe(false);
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
    const gamepix: SwipeFeedFacts = {
      feedName: 'GamePix',
      playsOnPhone: true,
      orientation: 'portrait',
      howToPlay: null,
      tags: [],
    };
    expect(swipeFeedChecks(gamepix)).toEqual([
      { rule: 'phone', passed: true, match: null },
      { rule: 'orientation', passed: true, match: 'portrait' },
    ]);
    expect(isSwipeFeedSuggestion(gamepix)).toBe(true);
    expect(isSwipeFeedSuggestion({ ...gamepix, orientation: 'landscape' })).toBe(false);
  });
});
