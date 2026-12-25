import { ApiError } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import {
  adminGate,
  groupedKey,
  hiddenBecause,
  ordinal,
  statusReason,
  strikeOutcome,
  swipeFeedCheckLabel,
  timeAgo,
} from './admin';
import { isAdminPath } from './admin-path';

describe('admin helpers', () => {
  it('groups a two-factor key in fours for typing', () => {
    expect(groupedKey('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP')).toBe(
      'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP',
    );
  });

  it('says why a Game is not on the site', () => {
    expect(statusReason('active', null)).toBeNull();
    expect(statusReason('hidden', 'manual')).toBe('Hidden by an admin');
    expect(statusReason('hidden', 'brand')).toBe('Brand filter');
    expect(statusReason('hidden', 'notFamilySafe')).toBe('Family-safe filter');
    expect(statusReason('broken', null)).toBe('Health check');
    expect(statusReason('broken', null, true)).toBe('Fixed? Check it');
  });

  it('labels and explains the Feed quality floor and duplicate Hidden reasons', () => {
    expect(statusReason('hidden', 'lowQuality')).toBe('Low quality');
    expect(statusReason('hidden', 'duplicate')).toBe('Same game on another Feed');
    expect(hiddenBecause('lowQuality')).toMatch(/quality score/);
    expect(hiddenBecause('duplicate')).toMatch(/same title/);
    expect(hiddenBecause('brand')).toMatch(/brand filter/);
  });

  it('words each Swipe feed check, passed or failed', () => {
    const label = (
      rule: Parameters<typeof swipeFeedCheckLabel>[0]['rule'],
      passed: boolean,
      match: string | null = null,
    ) => swipeFeedCheckLabel({ rule, passed, match });
    expect(label('phone', true)).toBe('Plays on phones');
    expect(label('phone', false)).toBe('Not on phones');
    expect(label('orientation', true, 'portrait')).toBe('Portrait');
    expect(label('orientation', true, 'both')).toBe('Portrait or landscape');
    expect(label('orientation', false, 'landscape')).toBe('Landscape only');
    expect(label('orientation', false)).toBe('No orientation from the Feed');
    expect(label('noClashingControls', true)).toBe('No swipe, drag, joystick or keyboard words');
    expect(label('noClashingControls', true, 'wasd')).toBe('Says “wasd”, but also tap or click');
    expect(label('noClashingControls', false, 'arrow keys')).toBe('How to play says “arrow keys”');
    expect(label('noClashingTag', false, 'swipe')).toBe('Tag: swipe');
    expect(label('noWeakerControls', false, 'hold')).toBe('How to play says “hold”');
    expect(label('tapGenre', true)).toBe('Genre: idle or clicker');
    expect(label('tapTag', true, 'clicker')).toBe('Tag: clicker');
    expect(label('tapTag', false)).toBe('No tap Tag');
    expect(label('tapWords', true, 'tap')).toBe('How to play says “tap”');
    expect(label('tapWords', false)).toBe('How to play doesn’t say tap or click');
  });

  it('turns an admin API refusal into the screen to show', () => {
    const refusal = (status: number, code: ConstructorParameters<typeof ApiError>[1]) =>
      adminGate(new ApiError(status, code, 'r', 'm'));
    expect(refusal(401, 'NOT_SIGNED_IN')).toBe('not-found');
    expect(refusal(404, 'NOT_FOUND')).toBe('not-found');
    expect(refusal(403, 'SECOND_FACTOR_SETUP_REQUIRED')).toBe('setup-required');
    expect(refusal(403, 'SECOND_FACTOR_REQUIRED')).toBe('required');
    expect(refusal(503, 'ADMIN_NOT_CONFIGURED')).toBe('unavailable');
    expect(refusal(500, 'INTERNAL_ERROR')).toBeUndefined();
    expect(adminGate(new TypeError('offline'))).toBeUndefined();
  });

  it('knows the admin pages', () => {
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/admin/games/golf-orbit')).toBe(true);
    expect(isAdminPath('/administrator')).toBe(false);
    expect(isAdminPath(null)).toBe(false);
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-10T14:00:00Z');
  const before = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

  it.each([
    [0, 'just now'],
    [12, '12 minutes ago'],
    [125, '2 hours ago'],
    [24 * 60, 'yesterday'],
    [3 * 24 * 60, '3 days ago'],
  ])('says a report %i minutes old arrived %s', (minutes, text) => {
    expect(timeAgo(before(minutes), now)).toBe(text);
  });
});

describe('the strike ladder line', () => {
  it('names the strike by its ordinal', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
    ]);
  });

  it('says what the next strike does', () => {
    expect(strikeOutcome('pause-24h')).toBe('chat paused for 24 hours');
    expect(strikeOutcome('pause-7d')).toBe('chat paused for 7 days');
    expect(strikeOutcome('remove')).toBe('chat access removed until an admin restores it');
  });
});
