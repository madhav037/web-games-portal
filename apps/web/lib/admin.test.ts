import { ApiError } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import { adminGate, groupedKey, statusReason } from './admin';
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
