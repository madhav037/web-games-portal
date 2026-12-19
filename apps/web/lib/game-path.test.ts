import { describe, expect, it } from 'vitest';
import { isGamePath, lostGameOf, slugOf } from './game-path';

describe('isGamePath', () => {
  it.each([
    ['/game/master-chess', true],
    ['/c/abcd2345', true],
    ['/r/abcd2345', true],
    ['/games/master-chess', false],
    ['/category/c', false],
    ['/', false],
    [null, false],
  ])('%s is a Game page: %s', (path, expected) => {
    expect(isGamePath(path)).toBe(expected);
  });
});

describe('slugOf', () => {
  it.each([
    ['/game/master-chess', 'master-chess'],
    ['/game/', ''],
    [null, ''],
  ])('%s has the slug %j', (path, expected) => {
    expect(slugOf(path)).toBe(expected);
  });
});

describe('lostGameOf', () => {
  it('turns a dead Game slug into search words and a title', () => {
    expect(lostGameOf('/game/robot-battle-3d')).toEqual({
      words: 'robot battle 3d',
      title: 'Robot Battle 3D',
    });
  });

  it('keeps filler words in the title but leaves them out of the search', () => {
    expect(lostGameOf('/game/free-sudoku-online-game')).toEqual({
      words: 'sudoku',
      title: 'Free Sudoku Online Game',
    });
  });

  it('caps a long slug at six words of twenty letters', () => {
    const { words, title } = lostGameOf(`/game/${'a'.repeat(30)}-b-c-d-e-f-g-h`);

    expect(words).toBe(`${'a'.repeat(20)} b c d e f`);
    expect(title).toHaveLength(30);
  });

  it('reads an escaped character as a word break', () => {
    expect(lostGameOf('/game/robot%20battle').words).toBe('robot battle');
  });

  it.each([['/game/'], ['/game/---'], [null]])('has no words or title for %s', (path) => {
    expect(lostGameOf(path)).toEqual({ words: '', title: null });
  });
});
