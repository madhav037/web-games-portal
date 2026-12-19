import { ApiError } from '@wgp/api-contract/api-error';
import { describe, expect, it } from 'vitest';
import { suspendedAccess } from './chat-access';

const suspended = (details?: { field: string; message: string }[]) =>
  new ApiError(403, 'CHAT_SUSPENDED', 'request-id', 'Chat is paused', details);

describe('suspendedAccess', () => {
  it('reads a pause and its end from CHAT_SUSPENDED', () => {
    const until = '2026-12-22T14:00:00.000Z';
    expect(suspendedAccess(suspended([{ field: 'until', message: until }]))).toEqual({
      state: 'paused',
      until,
    });
  });

  it('reads CHAT_SUSPENDED without an end as removed', () => {
    expect(suspendedAccess(suspended())).toEqual({ state: 'removed', until: null });
  });

  it('ignores every other error', () => {
    expect(suspendedAccess(new ApiError(403, 'REMOVED_FROM_ROOM', 'id', 'Removed'))).toBeNull();
    expect(suspendedAccess(new Error('offline'))).toBeNull();
  });
});
