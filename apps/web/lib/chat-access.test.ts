import { ApiError } from '@wgp/api-contract/api-error';
import { describe, expect, it } from 'vitest';
import { chatOffLine, suspendedAccess } from './chat-access';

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

describe('chatOffLine', () => {
  it('names the end of a pause and keeps the friends list', () => {
    expect(
      chatOffLine({ state: 'paused', until: '2026-12-22T14:00:00.000Z' }, 'add friends'),
    ).toMatch(
      /^Chat is paused until .+, so you can't add friends until then\. Your friends list still works\.$/,
    );
  });

  it('says chat is off when it was removed', () => {
    expect(chatOffLine({ state: 'removed', until: null }, 'invite friends')).toBe(
      "Chat is off for your account, so you can't invite friends. Your friends list still works.",
    );
  });
});
