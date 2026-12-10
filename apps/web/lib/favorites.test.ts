import { describe, expect, it } from 'vitest';
import { rememberPendingFavorite, takePendingFavorite } from './favorites';
import { memoryStorage } from './memory-storage';

const now = Date.parse('2026-12-10T12:00:00Z');
const minute = 60 * 1000;

describe('the Favorite a Guest asked for before signing in', () => {
  it('is handed out once after sign-in', () => {
    const storage = memoryStorage();
    rememberPendingFavorite(storage, 'golf-orbit', now);

    expect(takePendingFavorite(storage, now + 10 * minute)).toBe('golf-orbit');
    expect(takePendingFavorite(storage, now + 10 * minute)).toBeUndefined();
  });

  it('keeps only the latest heart tapped', () => {
    const storage = memoryStorage();
    rememberPendingFavorite(storage, 'golf-orbit', now);
    rememberPendingFavorite(storage, 'master-chess', now);

    expect(takePendingFavorite(storage, now)).toBe('master-chess');
  });

  it('is dropped once it is an hour old', () => {
    const storage = memoryStorage();
    rememberPendingFavorite(storage, 'golf-orbit', now);

    expect(takePendingFavorite(storage, now + 60 * minute)).toBeUndefined();
    expect(storage.length).toBe(0);
  });

  it('ignores anything that is not a pending Favorite', () => {
    expect(takePendingFavorite(memoryStorage({ 'pending-favorite': 'golf-orbit' }), now)).toBe(
      undefined,
    );
    expect(
      takePendingFavorite(
        memoryStorage({ 'pending-favorite': JSON.stringify({ slug: '../me', at: now }) }),
        now,
      ),
    ).toBeUndefined();
    expect(takePendingFavorite(undefined, now)).toBeUndefined();
  });
});
