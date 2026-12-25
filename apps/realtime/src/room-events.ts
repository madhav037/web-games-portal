export const roomEventsChannel = 'rooms:v1';
export const userEventsChannel = 'users:v1';

const ticketPattern = /^[A-Za-z0-9_-]{43}$/;

export interface RoomEvent {
  v: 1;
  type: string;
  roomId: string;
}

export interface TicketGrant {
  roomId?: string;
  userId: string;
}

export interface UserEvent {
  v: 1;
  type: string;
  to: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parse(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function ticketKey(ticket: unknown): string | null {
  return typeof ticket === 'string' && ticketPattern.test(ticket) ? `rooms:ticket:${ticket}` : null;
}

export function parseGrant(raw: string | null): TicketGrant | null {
  const value = parse(raw);
  if (!isRecord(value) || typeof value.userId !== 'string') return null;
  if (value.roomId === undefined) return { userId: value.userId };
  return typeof value.roomId === 'string' ? { roomId: value.roomId, userId: value.userId } : null;
}

export function parseUserEvent(raw: string): UserEvent | null {
  const value = parse(raw);
  return isRecord(value) &&
    value.v === 1 &&
    typeof value.type === 'string' &&
    Array.isArray(value.to) &&
    value.to.every((id) => typeof id === 'string')
    ? (value as unknown as UserEvent)
    : null;
}

export function parseRoomEvent(raw: string): RoomEvent | null {
  const value = parse(raw);
  return isRecord(value) &&
    value.v === 1 &&
    typeof value.type === 'string' &&
    typeof value.roomId === 'string'
    ? (value as unknown as RoomEvent)
    : null;
}

const departures = new Set(['member-left', 'member-removed']);

export function departedMember(event: RoomEvent): string | null {
  const { memberId } = event as RoomEvent & { memberId?: unknown };
  return departures.has(event.type) && typeof memberId === 'string' ? memberId : null;
}

export interface VoiceSignal {
  v: 1;
  to: string;
  kind: 'offer' | 'answer' | 'candidate';
  data: unknown;
}

export const signalMaxBytes = 16 * 1024;
const signalKinds = new Set(['offer', 'answer', 'candidate']);

export function parseVoiceSignal(value: unknown): VoiceSignal | null {
  if (
    !isRecord(value) ||
    value.v !== 1 ||
    typeof value.to !== 'string' ||
    typeof value.kind !== 'string' ||
    !signalKinds.has(value.kind)
  ) {
    return null;
  }
  const size = Buffer.byteLength(JSON.stringify(value.data ?? null));
  return size > signalMaxBytes ? null : (value as unknown as VoiceSignal);
}

export type PeerChange =
  | { kind: 'joined' | 'changed'; memberId: string; peers: string[] }
  | { kind: 'left'; memberId: string };

const privateTypes = new Set(['voice-peers-changed', 'voice-moved']);

const peerListKinds = { 'voice-joined': 'joined', 'voice-peers-changed': 'changed' } as const;

export function voicePeerChange(event: RoomEvent): PeerChange | null {
  const { memberId, peers } = event as RoomEvent & { memberId?: unknown; peers?: unknown };
  if (typeof memberId !== 'string') return null;
  if (event.type === 'voice-left') return { kind: 'left', memberId };
  const kind = peerListKinds[event.type as keyof typeof peerListKinds];
  if (kind && Array.isArray(peers) && peers.every((peer) => typeof peer === 'string')) {
    return { kind, memberId, peers };
  }
  return null;
}

export function privateTo(event: RoomEvent): string | null {
  const { memberId } = event as RoomEvent & { memberId?: unknown };
  return privateTypes.has(event.type) && typeof memberId === 'string' ? memberId : null;
}

export function hiddenFrom(event: RoomEvent): { relayed: RoomEvent; skipped: string[] } {
  const { hiddenFrom: listed, ...relayed } = event as RoomEvent & { hiddenFrom?: unknown };
  const skipped =
    event.type === 'message' && Array.isArray(listed)
      ? listed.filter((id): id is string => typeof id === 'string')
      : [];
  return { relayed, skipped };
}
