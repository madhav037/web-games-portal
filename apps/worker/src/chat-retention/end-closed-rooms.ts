import type { Redis } from 'ioredis';

const roomEventsChannel = 'rooms:v1';

export async function endClosedRooms(redis: Redis, roomIds: string[], now: Date): Promise<void> {
  for (const roomId of roomIds) {
    const key = `room:${roomId}:voice`;
    const [seats] =
      (await redis.multi().zrangebyscore(key, `(${now.getTime()}`, '+inf').del(key).exec()) ?? [];
    for (const memberId of (seats?.[1] ?? []) as string[]) {
      await redis.publish(
        roomEventsChannel,
        JSON.stringify({ v: 1, type: 'voice-left', roomId, memberId }),
      );
    }
    await redis.publish(roomEventsChannel, JSON.stringify({ v: 1, type: 'room-closed', roomId }));
  }
}
