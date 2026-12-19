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
