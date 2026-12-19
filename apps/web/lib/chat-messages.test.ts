import type { ChatMessage, RoomChatApiClient } from '@wgp/api-contract/room-chat';
import { describe, expect, it, vi } from 'vitest';
import { announcementFor, arrivedFromOthers, mergeMessages, messagesSince } from './chat-messages';

const mia = '0190a000-0000-7000-8000-0000000000aa';
const leo = '0190a000-0000-7000-8000-0000000000bb';
const ada = '0190a000-0000-7000-8000-0000000000cc';

const message = (id: string, body = id, memberId = mia, chatName = 'Mia'): ChatMessage => ({
  id: `0190a000-0000-7000-8000-00000000000${id}`,
  memberId,
  chatName,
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

describe('messages that arrived from others', () => {
  const held = [
    message('1'),
    message('2', 'hi', leo, 'Leo'),
    message('3'),
    message('4', 'yo', ada, 'Ada'),
  ];

  it('are the ones newer than the last message seen, never my own', () => {
    expect(arrivedFromOthers(held, message('1').id, mia)).toEqual([held[1], held[3]]);
  });

  it('are none when nothing newer came in', () => {
    expect(arrivedFromOthers(held, message('4').id, mia)).toEqual([]);
  });
});

describe('announcing a burst of new messages', () => {
  it('reads a single message out with its sender', () => {
    expect(announcementFor([message('1', 'try the left ramp', leo, 'Leo')])).toBe(
      'Leo: try the left ramp',
    );
  });

  it('sums up a burst once, naming each sender once', () => {
    expect(
      announcementFor([
        message('1', 'a', leo, 'Leo'),
        message('2', 'b', ada, 'Ada'),
        message('3', 'c', leo, 'Leo'),
      ]),
    ).toBe('3 new messages from Leo and Ada');
    expect(
      announcementFor([
        message('1', 'a', leo, 'Leo'),
        message('2', 'b', ada, 'Ada'),
        message('3', 'c', mia, 'Mia'),
      ]),
    ).toBe('3 new messages from Leo, Ada and Mia');
  });
});
