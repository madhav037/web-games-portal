import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { captureLogs } from '@wgp/observability/testing';
import { Redis } from 'ioredis';
import { randomBytes, randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';
import { type Realtime, startRealtime } from '../src/realtime.js';

const webOrigin = 'http://localhost:3000';

describe('realtime over a real socket', () => {
  let container: StartedRedisContainer;
  let redis: Redis;
  let realtime: Realtime;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    container = await new RedisContainer('redis:8-alpine').start();
    redis = new Redis(container.getConnectionUrl());
    realtime = await startRealtime(
      loadEnv({ PORT: '3008', REDIS_URL: container.getConnectionUrl(), WEB_ORIGIN: webOrigin }),
      { port: 0 },
    );
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await realtime?.close();
    redis?.disconnect();
    await container?.stop();
  });

  async function grant(
    roomId: string | undefined,
    userId: string = randomUUID(),
    ttl = 60_000,
  ): Promise<string> {
    const ticket = randomBytes(32).toString('base64url');
    await redis.set(`rooms:ticket:${ticket}`, JSON.stringify({ roomId, userId }), 'PX', ttl);
    return ticket;
  }

  const accountTicket = (userId: string) => grant(undefined, userId);

  function connect(ticket: unknown, origin = webOrigin, port = realtime.port): Promise<Socket> {
    const socket = io(`http://127.0.0.1:${port}`, {
      auth: { ticket },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      extraHeaders: { origin },
    });
    sockets.push(socket);
    return new Promise((resolve, reject) => {
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', (error) => reject(error));
    });
  }

  function received(socket: Socket): unknown[] {
    const events: unknown[] = [];
    socket.on('room-event', (event: unknown) => events.push(event));
    return events;
  }

  function receivedForAccount(socket: Socket): unknown[] {
    const events: unknown[] = [];
    socket.on('user-event', (event: unknown) => events.push(event));
    return events;
  }

  const publish = (event: unknown) =>
    redis.publish('rooms:v1', typeof event === 'string' ? event : JSON.stringify(event));

  const publishToUsers = (event: unknown) =>
    redis.publish('users:v1', typeof event === 'string' ? event : JSON.stringify(event));

  const dropped = (socket: Socket) =>
    new Promise<string>((resolve) => socket.once('disconnect', resolve));

  it('joins the room of a valid ticket and relays its events, and the ticket works once', async () => {
    const roomId = randomUUID();
    const ticket = await grant(roomId);
    const socket = await connect(ticket);
    const events = received(socket);
    const event = { v: 1, type: 'message', roomId, message: { id: randomUUID(), body: 'hi' } };

    await publish(event);

    await expect.poll(() => events).toEqual([event]);
    expect(await redis.exists(`rooms:ticket:${ticket}`)).toBe(0);
    await expect(connect(ticket)).rejects.toThrow('TICKET_REFUSED');
  });

  it('refuses an expired ticket, an unknown ticket and no ticket', async () => {
    const expired = await grant(randomUUID(), randomUUID(), 50);
    await new Promise((resolve) => setTimeout(resolve, 150));

    for (const ticket of [expired, randomBytes(32).toString('base64url'), undefined, 42]) {
      await expect(connect(ticket)).rejects.toThrow('TICKET_REFUSED');
    }
  });

  it('refuses a socket opened from another origin, even with a valid ticket', async () => {
    const ticket = await grant(randomUUID());

    await expect(connect(ticket, 'https://elsewhere.example')).rejects.toThrow();
    expect(await redis.exists(`rooms:ticket:${ticket}`)).toBe(1);
  });

  it("relays a rooms:v1 event only to that room's sockets and skips malformed ones", async () => {
    const [roomA, roomB] = [randomUUID(), randomUUID()];
    const inA = received(await connect(await grant(roomA)));
    const alsoInA = received(await connect(await grant(roomA)));
    const inB = received(await connect(await grant(roomB)));
    const forA = { v: 1, type: 'member-joined', roomId: roomA, memberId: randomUUID() };
    const forB = { v: 1, type: 'member-joined', roomId: roomB, memberId: randomUUID() };

    await publish('not json');
    await publish({ v: 2, type: 'message', roomId: roomA });
    await publish({ v: 1, type: 'message' });
    await publish(forA);
    await publish(forB);

    await expect.poll(() => inB).toEqual([forB]);
    expect(inA).toEqual([forA]);
    expect(alsoInA).toEqual([forA]);
  });

  it("tells the room, then disconnects only that Account's sockets in that room when it is removed or leaves", async () => {
    const [roomId, otherRoom] = [randomUUID(), randomUUID()];
    const [leo, mia] = [randomUUID(), randomUUID()];
    const leoTab = await connect(await grant(roomId, leo));
    const leoOtherTab = await connect(await grant(roomId, leo));
    const leoElsewhere = await connect(await grant(otherRoom, leo));
    const miaTab = await connect(await grant(roomId, mia));
    const [leoSaw, miaSaw] = [received(leoTab), received(miaTab)];
    const leoDropped = Promise.all([dropped(leoTab), dropped(leoOtherTab)]);
    const removed = { v: 1, type: 'member-removed', roomId, memberId: leo };

    await publish(removed);

    expect(await leoDropped).toEqual(['io server disconnect', 'io server disconnect']);
    expect(leoSaw).toEqual([removed]);
    await expect.poll(() => miaSaw).toEqual([removed]);
    expect(miaTab.connected).toBe(true);
    expect(leoElsewhere.connected).toBe(true);

    const miaDropped = dropped(miaTab);
    await publish({ v: 1, type: 'member-left', roomId, memberId: mia });
    expect(await miaDropped).toBe('io server disconnect');
    expect(leoElsewhere.connected).toBe(true);
  });

  it('drops a sanctioned Account from every room it was in while the other members see it leave', async () => {
    const [owned, joined] = [randomUUID(), randomUUID()];
    const [leo, mia, ada] = [randomUUID(), randomUUID(), randomUUID()];
    const leoTabs = await Promise.all([
      connect(await grant(owned, leo)),
      connect(await grant(joined, leo)),
    ]);
    const miaSaw = received(await connect(await grant(owned, mia)));
    const adaTab = await connect(await grant(joined, ada));
    const adaSaw = received(adaTab);
    const leoDropped = Promise.all(
      leoTabs.map((socket) => new Promise<string>((resolve) => socket.once('disconnect', resolve))),
    );
    const sanction = [
      { v: 1, type: 'member-left', roomId: joined, memberId: leo },
      { v: 1, type: 'member-left', roomId: owned, memberId: leo },
      { v: 1, type: 'owner-changed', roomId: owned, ownerId: mia },
    ];

    for (const event of sanction) await publish(event);

    expect(await leoDropped).toEqual(['io server disconnect', 'io server disconnect']);
    await expect.poll(() => miaSaw).toEqual(sanction.slice(1));
    expect(adaSaw).toEqual(sanction.slice(0, 1));
    expect(adaTab.connected).toBe(true);
  });

  it('skips the sockets of Accounts in hiddenFrom for a message, reaches the others, and never relays the list', async () => {
    const [roomId, otherRoom] = [randomUUID(), randomUUID()];
    const [leo, mia, ada] = [randomUUID(), randomUUID(), randomUUID()];
    const leoSaw = received(await connect(await grant(roomId, leo)));
    const leoOtherTabSaw = received(await connect(await grant(roomId, leo)));
    const miaSaw = received(await connect(await grant(roomId, mia)));
    const adaSaw = received(await connect(await grant(roomId, ada)));
    const leoElsewhereSaw = received(await connect(await grant(otherRoom, leo)));
    const message = { id: randomUUID(), memberId: mia, body: 'hi' };

    await publish({ v: 1, type: 'message', roomId, message, hiddenFrom: [leo] });
    await publish({ v: 1, type: 'message', roomId: otherRoom, message, hiddenFrom: [] });

    const relayed = { v: 1, type: 'message', roomId, message };
    await expect.poll(() => adaSaw).toEqual([relayed]);
    expect(miaSaw).toEqual([relayed]);
    await expect
      .poll(() => leoElsewhereSaw)
      .toEqual([{ v: 1, type: 'message', roomId: otherRoom, message }]);
    expect(leoSaw).toEqual([]);
    expect(leoOtherTabSaw).toEqual([]);
  });

  it("relays an admin's message-hidden to every socket of that room and no other", async () => {
    const [roomId, otherRoom] = [randomUUID(), randomUUID()];
    const [miaSaw, leoSaw, elsewhereSaw] = [
      received(await connect(await grant(roomId))),
      received(await connect(await grant(roomId))),
      received(await connect(await grant(otherRoom))),
    ];
    const hidden = { v: 1, type: 'message-hidden', roomId, messageId: randomUUID() };
    const marker = { v: 1, type: 'room-closed', roomId: otherRoom };

    await publish(hidden);
    await publish(marker);

    await expect.poll(() => miaSaw).toEqual([hidden]);
    await expect.poll(() => leoSaw).toEqual([hidden]);
    await expect.poll(() => elsewhereSaw).toEqual([marker]);
  });

  it('joins only the Account of a ticket without a room, so room events never reach it', async () => {
    const [roomId, mia] = [randomUUID(), randomUUID()];
    const accountSocket = await connect(await accountTicket(mia));
    const [roomSaw, accountSaw] = [received(accountSocket), receivedForAccount(accountSocket)];
    const inRoomSaw = received(await connect(await grant(roomId, mia)));
    const forMia = { v: 1, type: 'friend-removed', to: [mia], friendId: randomUUID() };

    await publish({ v: 1, type: 'room-closed', roomId });
    await publishToUsers(forMia);

    await expect.poll(() => accountSaw).toHaveLength(1);
    await expect.poll(() => inRoomSaw).toHaveLength(1);
    expect(roomSaw).toEqual([]);
  });

  it('relays a users:v1 event only to the listed Accounts’ sockets, without the list, across two instances', async () => {
    const second = await startRealtime(
      loadEnv({ PORT: '3008', REDIS_URL: container.getConnectionUrl(), WEB_ORIGIN: webOrigin }),
      { port: 0 },
    );
    try {
      const [mia, leo, ada] = [randomUUID(), randomUUID(), randomUUID()];
      const miaHere = receivedForAccount(await connect(await accountTicket(mia)));
      const miaThere = receivedForAccount(
        await connect(await accountTicket(mia), webOrigin, second.port),
      );
      const miaInRoom = receivedForAccount(await connect(await grant(randomUUID(), mia)));
      const leoThere = receivedForAccount(
        await connect(await accountTicket(leo), webOrigin, second.port),
      );
      const adaHere = receivedForAccount(await connect(await accountTicket(ada)));
      const presence = { state: 'online', until: new Date().toISOString() };
      const event = { v: 1, type: 'presence-changed', to: [mia, leo], friendId: ada, presence };
      const marker = { v: 1, type: 'friend-removed', to: [ada], friendId: mia };

      await publishToUsers('not json');
      await publishToUsers({ v: 2, type: 'presence-changed', to: [ada] });
      await publishToUsers({ v: 1, type: 'presence-changed', to: 'everyone' });
      await publishToUsers(event);
      await publishToUsers(marker);

      const relayed = { v: 1, type: 'presence-changed', friendId: ada, presence };
      await expect.poll(() => adaHere).toEqual([{ v: 1, type: 'friend-removed', friendId: mia }]);
      for (const seen of [miaHere, miaThere, miaInRoom, leoThere]) {
        await expect.poll(() => seen).toEqual([relayed]);
      }
    } finally {
      await second.close();
    }
  });

  it("disconnects every socket of an Account on account-closed, in rooms or not, and nobody else's", async () => {
    const [mia, leo] = [randomUUID(), randomUUID()];
    const miaAccount = await connect(await accountTicket(mia));
    const miaRoom = await connect(await grant(randomUUID(), mia));
    const leoAccount = await connect(await accountTicket(leo));
    const miaGone = Promise.all([dropped(miaAccount), dropped(miaRoom)]);

    await publishToUsers({ v: 1, type: 'account-closed', to: [mia] });

    expect(await miaGone).toEqual(['io server disconnect', 'io server disconnect']);
    expect(leoAccount.connected).toBe(true);
  });

  it('logs a join with the Account and room IDs, never the ticket', async () => {
    const roomId = randomUUID();
    const userId = randomUUID();
    const ticket = await grant(roomId, userId);

    const lines = await captureLogs(async () => {
      await connect(ticket);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(lines).toContainEqual(
      expect.objectContaining({ event: 'realtime-join', userId, roomId }),
    );
    expect(JSON.stringify(lines)).not.toContain(ticket);
  });

  describe('voice-signal', () => {
    const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

    function signals(socket: Socket): unknown[] {
      const got: unknown[] = [];
      socket.on('voice-signal', (signal: unknown) => got.push(signal));
      return got;
    }

    const signal = (to: string, data: unknown = { sdp: 'v=0' }, kind = 'offer') => ({
      v: 1,
      to,
      kind,
      data,
    });

    async function voiceRoom() {
      const roomId = randomUUID();
      const [mia, leo, ava] = [randomUUID(), randomUUID(), randomUUID()];
      const miaTab = await connect(await grant(roomId, mia));
      const leoTab = await connect(await grant(roomId, leo));
      const avaTab = await connect(await grant(roomId, ava));
      const miaGot = signals(miaTab);
      const leoGot = signals(leoTab);
      const avaGot = signals(avaTab);
      const seen = received(avaTab);
      await publish({ v: 1, type: 'voice-joined', roomId, memberId: mia, peers: [] });
      await publish({ v: 1, type: 'voice-joined', roomId, memberId: leo, peers: [mia] });
      await expect.poll(() => seen.length).toBe(2);
      return { roomId, mia, leo, ava, miaTab, leoTab, avaTab, miaGot, leoGot, avaGot };
    }

    it('forwards a signal to an allowed peer with who sent it, both ways, and to nobody else', async () => {
      const { mia, leo, miaTab, leoTab, miaGot, leoGot, avaGot } = await voiceRoom();

      leoTab.emit('voice-signal', signal(mia));
      await expect
        .poll(() => miaGot)
        .toEqual([{ v: 1, from: leo, kind: 'offer', data: { sdp: 'v=0' } }]);
      miaTab.emit('voice-signal', signal(leo, { sdp: 'answer' }, 'answer'));
      await expect
        .poll(() => leoGot)
        .toEqual([{ v: 1, from: mia, kind: 'answer', data: { sdp: 'answer' } }]);
      await settle();
      expect(avaGot).toEqual([]);
    });

    it('drops a signal to a Member not in the list, a malformed one, and one over 16 KB', async () => {
      const { mia, leo, ava, leoTab, avaTab, miaGot, avaGot } = await voiceRoom();

      avaTab.emit('voice-signal', signal(mia));
      leoTab.emit('voice-signal', signal(ava));
      leoTab.emit('voice-signal', { ...signal(mia), v: 2 });
      leoTab.emit('voice-signal', { ...signal(mia), kind: 'shout' });
      leoTab.emit('voice-signal', 'not a signal');
      leoTab.emit('voice-signal', signal(mia, { sdp: 'x'.repeat(16 * 1024) }));
      leoTab.emit('voice-signal', signal(mia, { sdp: 'fits' }));

      await expect
        .poll(() => miaGot)
        .toEqual([{ v: 1, from: leo, kind: 'offer', data: { sdp: 'fits' } }]);
      await settle();
      expect(miaGot).toHaveLength(1);
      expect(avaGot).toEqual([]);
    });

    it('drops signals past 60 per socket in 10 seconds', async () => {
      const { mia, leoTab, miaGot } = await voiceRoom();

      for (let index = 0; index < 70; index += 1) {
        leoTab.emit('voice-signal', signal(mia, { index }, 'candidate'));
      }

      await expect.poll(() => miaGot.length).toBe(60);
      await settle();
      expect(miaGot).toHaveLength(60);
    });

    it('stops forwarding between two Members once either has left Voice', async () => {
      const { roomId, mia, leo, miaTab, leoTab, miaGot, leoGot, avaTab } = await voiceRoom();
      const seen = received(avaTab);
      leoTab.emit('voice-signal', signal(mia));
      await expect.poll(() => miaGot).toHaveLength(1);

      await publish({ v: 1, type: 'voice-left', roomId, memberId: leo });
      await expect.poll(() => seen.length).toBe(1);
      leoTab.emit('voice-signal', signal(mia));
      miaTab.emit('voice-signal', signal(leo));

      await settle();
      expect(miaGot).toHaveLength(1);
      expect(leoGot).toEqual([]);
    });

    it('drops signals between a pair once voice-peers-changed leaves them out, keeps a third peer, and tells only the two Members', async () => {
      const { roomId, mia, leo, ava, miaTab, leoTab, avaTab, miaGot, leoGot, avaGot } =
        await voiceRoom();
      const [miaSeen, leoSeen, avaSeen] = [received(miaTab), received(leoTab), received(avaTab)];
      await publish({ v: 1, type: 'voice-joined', roomId, memberId: ava, peers: [mia, leo] });
      await expect
        .poll(() => [miaSeen, leoSeen, avaSeen].map((seen) => seen.length))
        .toEqual([1, 1, 1]);
      for (const seen of [miaSeen, leoSeen, avaSeen]) seen.splice(0);

      await publish({ v: 1, type: 'voice-peers-changed', roomId, memberId: mia, peers: [ava] });
      await publish({ v: 1, type: 'voice-peers-changed', roomId, memberId: leo, peers: [ava] });
      await expect.poll(() => miaSeen.length + leoSeen.length).toBe(2);
      leoTab.emit('voice-signal', signal(mia));
      miaTab.emit('voice-signal', signal(leo));
      avaTab.emit('voice-signal', signal(mia));
      avaTab.emit('voice-signal', signal(leo));
      miaTab.emit('voice-signal', signal(ava));

      await expect.poll(() => miaGot).toEqual([expect.objectContaining({ from: ava })]);
      await expect.poll(() => leoGot).toEqual([expect.objectContaining({ from: ava })]);
      await expect.poll(() => avaGot).toEqual([expect.objectContaining({ from: mia })]);
      expect(miaSeen).toEqual([
        { v: 1, type: 'voice-peers-changed', roomId, memberId: mia, peers: [ava] },
      ]);
      expect(leoSeen).toEqual([
        { v: 1, type: 'voice-peers-changed', roomId, memberId: leo, peers: [ava] },
      ]);
      await settle();
      expect(avaSeen).toEqual([]);

      await publish({
        v: 1,
        type: 'voice-peers-changed',
        roomId,
        memberId: leo,
        peers: [mia, ava],
      });
      await publish({
        v: 1,
        type: 'voice-peers-changed',
        roomId,
        memberId: mia,
        peers: [leo, ava],
      });
      await expect.poll(() => miaSeen.length).toBe(2);
      leoTab.emit('voice-signal', signal(mia));
      await expect.poll(() => miaGot).toHaveLength(2);
      expect(miaGot[1]).toMatchObject({ from: leo });
    });

    it("tells only that Member's own tabs that their Voice moved", async () => {
      const { roomId, mia, miaTab, leoTab, avaTab } = await voiceRoom();
      const miaSeen = received(miaTab);
      const otherTabSeen = received(await connect(await grant(roomId, mia)));
      const [leoSeen, avaSeen] = [received(leoTab), received(avaTab)];
      const moved = { v: 1, type: 'voice-moved', roomId, memberId: mia, callId: randomUUID() };
      const marker = { v: 1, type: 'room-closed', roomId };

      await publish(moved);
      await publish(marker);

      await expect.poll(() => miaSeen).toEqual([moved, marker]);
      await expect.poll(() => otherTabSeen).toEqual([moved, marker]);
      await expect.poll(() => leoSeen).toEqual([marker]);
      await expect.poll(() => avaSeen).toEqual([marker]);
    });

    it('never logs a signal', async () => {
      const { mia, leoTab, miaGot } = await voiceRoom();

      const lines = await captureLogs(async () => {
        leoTab.emit('voice-signal', signal(mia, { candidate: 'candidate:secret-203.0.113.9' }));
        await expect.poll(() => miaGot.length).toBe(1);
      });

      expect(JSON.stringify(lines)).not.toContain('secret-203.0.113.9');
    });
  });

  it('answers a health probe over plain HTTP', async () => {
    const response = await fetch(`http://127.0.0.1:${realtime.port}/health`);

    expect(response.status).toBe(200);
  });
});
