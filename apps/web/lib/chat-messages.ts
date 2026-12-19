import type { ChatMessage, RoomChatApiClient } from '@wgp/api-contract/room-chat';

export function mergeMessages(held: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(held.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export async function messagesSince(
  api: Pick<RoomChatApiClient, 'listMessages'>,
  code: string,
  after: string | undefined,
): Promise<ChatMessage[]> {
  if (!after) return (await api.listMessages(code, {})).data;
  const found: ChatMessage[] = [];
  let before: string | undefined;
  do {
    const page = await api.listMessages(code, { after, limit: 100, ...(before ? { before } : {}) });
    found.push(...page.data);
    before = page.meta.nextCursor ?? undefined;
  } while (before);
  return found;
}

export function arrivedFromOthers(
  messages: ChatMessage[],
  after: string | undefined,
  me: string | undefined,
): ChatMessage[] {
  return messages.filter(
    (message) => (after === undefined || message.id > after) && message.memberId !== me,
  );
}

export function announcementFor(burst: ChatMessage[]): string {
  const [first] = burst;
  if (burst.length === 1 && first) return `${first.chatName}: ${first.body}`;
  const senders = [...new Set(burst.map((message) => message.chatName))];
  const last = senders.pop();
  const names = senders.length > 0 ? `${senders.join(', ')} and ${last}` : last;
  return `${burst.length} new messages from ${names}`;
}
