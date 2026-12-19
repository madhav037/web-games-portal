import type { ChatMessage, RoomChatApiClient } from '@wgp/api-contract/room-chat';
import { describe, expect, it, vi } from 'vitest';
import { mergeMessages, messagesSince } from './chat-messages';

const message = (id: string, body = id): ChatMessage => ({
  id: `0190a000-0000-7000-8000-00000000000${id}`,
  memberId: '0190a000-0000-7000-8000-0000000000aa',
  chatName: 'Mia',
  body,
  sentAt: '2026-12-19T10:00:00.000Z',
});

describe('merging chat messages', () => {
  it('keeps one copy of each message, oldest first', () => {
    const merged = mergeMessages(
      [message('1'), message('3')],
      [message('4'), message('2'), message('3', 'again')],
    );

    expect(merged.map(({ body }) => body)).toEqual(['1', '2', 'again', '4']);
  });
});

describe('catching up on messages', () => {
  function fakeApi(pages: Record<string, { data: ChatMessage[]; nextCursor: string | null }>) {
    const listMessages = vi.fn<RoomChatApiClient['listMessages']>(async (_code, query = {}) => {
      const page = pages[query.before ?? ''] ?? { data: [], nextCursor: null };
      return { data: page.data, meta: { nextCursor: page.nextCursor } };
    });
    return { listMessages };
  }

  it('reads the newest page when it holds nothing yet', async () => {
    const api = fakeApi({ '': { data: [message('2'), message('1')], nextCursor: null } });

    expect(await messagesSince(api, 'k7wq9mxe', undefined)).toEqual([message('2'), message('1')]);
    expect(api.listMessages).toHaveBeenCalledWith('k7wq9mxe', {});
  });

  it('pages through every message newer than the last one it holds', async () => {
    const last = message('1').id;
    const api = fakeApi({
      '': { data: [message('4'), message('3')], nextCursor: message('3').id },
      [message('3').id]: { data: [message('2')], nextCursor: null },
    });

    expect(await messagesSince(api, 'k7wq9mxe', last)).toEqual([
      message('4'),
      message('3'),
      message('2'),
    ]);
    expect(api.listMessages.mock.calls).toEqual([
      ['k7wq9mxe', { after: last, limit: 100 }],
      ['k7wq9mxe', { after: last, limit: 100, before: message('3').id }],
    ]);
  });
});
