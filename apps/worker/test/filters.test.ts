import { describe, expect, it } from 'vitest';
import {
  filterReason,
  gamepixFilterReason,
  gamepixQualityFloor,
  handLists,
} from '../src/feed-sync/filters.js';
import type { GamepixEntry } from '../src/feed-sync/gamepix-source.js';
import type { PlaygamaEntry } from '../src/feed-sync/playgama-source.js';

function gamepixEntry(id: string, overrides: Partial<GamepixEntry> = {}): GamepixEntry {
  return {
    id,
    namespace: `game-${id}`,
    title: `Game ${id}`,
    url: `https://play.gamepix.com/game-${id}/embed`,
    image: `https://img.gamepix.com/games/game-${id}/icon.png`,
    ...overrides,
  };
}

const gamepixLists = (lists: Partial<(typeof handLists)['GamePix']>) => ({
  ...handLists.GamePix,
  ...lists,
});

describe('GamePix filters', () => {
  it('hides a Game below the quality floor as low-quality and passes one at or above it', () => {
    expect(gamepixFilterReason(gamepixEntry('1', { quality_score: 0.21 }))).toBe('lowQuality');
    expect(
      gamepixFilterReason(gamepixEntry('2', { quality_score: gamepixQualityFloor })),
    ).toBeNull();
  });

  it('passes a Game with no quality score', () => {
    expect(gamepixFilterReason(gamepixEntry('1'))).toBeNull();
  });

  it('hides a Game once the floor rises above its score and restores it once the floor drops', () => {
    const entry = gamepixEntry('1', { quality_score: 0.6 });

    expect(gamepixFilterReason(entry, handLists.GamePix, 0.7)).toBe('lowQuality');
    expect(gamepixFilterReason(entry, handLists.GamePix, 0.4)).toBeNull();
  });

  it('hides a GamePix id on the GamePix hide-as-brand list as brand', () => {
    const lists = gamepixLists({ hiddenAsBrandIds: new Set(['40199']) });

    expect(gamepixFilterReason(gamepixEntry('40199'), lists)).toBe('brand');
  });

  it('passes every word filter for a GamePix id on the GamePix allowlist', () => {
    const lists = gamepixLists({ allowlistIds: new Set(['40199']) });

    expect(
      gamepixFilterReason(
        gamepixEntry('40199', { title: 'Skibidi Horror Casino', category: 'horror' }),
        lists,
      ),
    ).toBeNull();
  });

  it('ignores the Playgama hand lists', () => {
    const [hiddenAsBrandId] = handLists.Playgama.hiddenAsBrandIds;
    const [allowlistId] = handLists.Playgama.allowlistIds;

    expect(gamepixFilterReason(gamepixEntry(hiddenAsBrandId ?? ''))).toBeNull();
    expect(
      gamepixFilterReason(gamepixEntry(allowlistId ?? '', { title: 'Scary Casino Night' })),
    ).toBe('notFamilySafe');
  });

  it('starts with empty GamePix hand lists', () => {
    expect(handLists.GamePix.hiddenAsBrandIds.size).toBe(0);
    expect(handLists.GamePix.allowlistIds.size).toBe(0);
  });
});

describe('Playgama filters', () => {
  it('ignores the GamePix hand lists', () => {
    const entry: PlaygamaEntry = {
      id: '40199',
      slug: 'grand-shift-auto',
      title: 'Grand Shift Auto',
      gameURL: 'https://playgama.com/export/game/grand-shift-auto',
      images: ['https://static.playgama.com/grand-shift-auto/big.png'],
    };
    const gamepixListed = {
      hiddenAsBrandIds: new Set(['40199']),
      allowlistIds: new Set<string>(),
    };

    expect(filterReason(entry)).toBeNull();
    expect(filterReason(entry, gamepixListed)).toBe('brand');
  });
});
