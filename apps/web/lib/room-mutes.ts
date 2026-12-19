import { deviceList } from './device-list';

export type RoomMute = { code: string; memberId: string };

export const roomMutesKey = 'room-mutes';

const isRoomMute = (value: unknown): value is RoomMute => {
  if (typeof value !== 'object' || value === null) return false;
  const { code, memberId } = value as Record<string, unknown>;
  return typeof code === 'string' && typeof memberId === 'string';
};

export const roomMutes = deviceList({ key: roomMutesKey, isItem: isRoomMute });

export const mutedIn = (mutes: readonly RoomMute[], code: string): Set<string> =>
  new Set(mutes.filter((mute) => mute.code === code).map((mute) => mute.memberId));

export function toggleMute(storage: Storage | undefined, code: string, memberId: string): void {
  const mutes = roomMutes.read(storage);
  const rest = mutes.filter((mute) => mute.code !== code || mute.memberId !== memberId);
  roomMutes.write(storage, rest.length < mutes.length ? rest : [...mutes, { code, memberId }]);
}
