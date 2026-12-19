import { createAdapter } from '@socket.io/redis-adapter';
import {
  Counter,
  Gauge,
  JsonLogger,
  type MetricsServer,
  metricNames,
  metricsRegistry,
  startMetricsServer,
} from '@wgp/observability';
import { Redis } from 'ioredis';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import type { Env } from './env.js';
import {
  departedMember,
  type PeerChange,
  voicePeerChange,
  hiddenFrom,
  parseGrant,
  parseRoomEvent,
  parseUserEvent,
  parseVoiceSignal,
  privateTo,
  roomEventsChannel,
  type TicketGrant,
  ticketKey,
  userEventsChannel,
} from './room-events.js';

export interface Realtime {
  port: number;
  close(): Promise<void>;
}

const context = 'Realtime';
const signalLimit = 60;
const signalWindowMs = 10_000;

interface SocketGrant extends TicketGrant {
  voicePeers: Set<string>;
  signalTimes: number[];
}

const memberRoom = (roomId: string, userId: string) => `member:${roomId}:${userId}`;

function withinSignalLimit(grant: SocketGrant, now: number): boolean {
  while (grant.signalTimes.length > 0 && (grant.signalTimes[0] ?? now) <= now - signalWindowMs) {
    grant.signalTimes.shift();
  }
  if (grant.signalTimes.length >= signalLimit) return false;
  grant.signalTimes.push(now);
  return true;
}

function updatePeers(grant: SocketGrant, change: PeerChange): void {
  if (change.memberId === grant.userId) {
    grant.voicePeers = new Set(change.kind === 'left' ? [] : change.peers);
  } else if (change.kind !== 'left' && change.peers.includes(grant.userId)) {
    grant.voicePeers.add(change.memberId);
  } else if (change.kind !== 'joined') {
    grant.voicePeers.delete(change.memberId);
  }
}

export async function startRealtime(
  env: Env,
  { port = env.PORT }: { port?: number } = {},
): Promise<Realtime> {
  const logger = new JsonLogger();
  const registry = metricsRegistry();
  const sockets = new Gauge({
    name: metricNames.realtimeSockets,
    help: 'Open room sockets on this instance',
    registers: [registry],
  });
  const refused = new Counter({
    name: metricNames.realtimeTicketsRefused,
    help: 'Socket connections refused for a missing, used or expired ticket',
    registers: [registry],
  });
  const relayed = new Counter({
    name: metricNames.realtimeEvents,
    help: 'rooms:v1 and users:v1 events relayed to this instance, by type',
    labelNames: ['type'],
    registers: [registry],
  });

  const redis = new Redis(env.REDIS_URL).on('error', (error: Error) =>
    logger.warn({ event: 'redis-error', reason: error.message || error.name }, context),
  );
  const [adapterPub, adapterSub, events] = [
    redis.duplicate(),
    redis.duplicate(),
    redis.duplicate(),
  ];

  const http = createServer((request, response) => {
    response.writeHead(request.url === '/health' ? 200 : 404).end();
  });
  const webOrigin = new URL(env.WEB_ORIGIN).origin;
  const io = new Server(http, {
    cors: { origin: webOrigin },
    allowRequest: (request, answer) => answer(null, request.headers.origin === webOrigin),
    serveClient: false,
    adapter: createAdapter(adapterPub, adapterSub),
  });

  io.use((socket, next) => {
    const ticket: unknown = (socket.handshake.auth as Record<string, unknown>).ticket;
    const key = ticketKey(ticket);
    const refuse = () => {
      refused.inc();
      next(new Error('TICKET_REFUSED'));
    };
    if (!key) return refuse();
    redis.getdel(key).then(
      (raw) => {
        const grant = parseGrant(raw);
        if (!grant) return refuse();
        socket.data = { ...grant, voicePeers: new Set(), signalTimes: [] } satisfies SocketGrant;
        next();
      },
      () => refuse(),
    );
  });

  io.on('connection', (socket) => {
    const grant = socket.data as SocketGrant;
    const { roomId, userId } = grant;
    void socket.join(
      roomId ? [`room:${roomId}`, memberRoom(roomId, userId), `user:${userId}`] : `user:${userId}`,
    );
    sockets.inc();
    logger.log({ event: 'realtime-join', userId, roomId }, context);
    socket.on('disconnect', () => sockets.dec());
    socket.on('voice-signal', (raw: unknown) => {
      const signal = parseVoiceSignal(raw);
      if (
        !roomId ||
        !signal ||
        !grant.voicePeers.has(signal.to) ||
        !withinSignalLimit(grant, Date.now())
      ) {
        return;
      }
      io.to(memberRoom(roomId, signal.to)).emit('voice-signal', {
        v: 1,
        from: userId,
        kind: signal.kind,
        data: signal.data,
      });
    });
  });

  const relayToUsers = (raw: string) => {
    const event = parseUserEvent(raw);
    if (!event) return;
    relayed.inc({ type: event.type });
    const { to, ...forUsers } = event;
    const accounts = to.map((id) => `user:${id}`);
    if (event.type === 'account-closed') io.local.in(accounts).disconnectSockets(true);
    else io.local.to(accounts).emit('user-event', forUsers);
  };

  events.on('message', (channel: string, raw: string) => {
    if (channel === userEventsChannel) return relayToUsers(raw);
    const event = parseRoomEvent(raw);
    if (!event) return;
    relayed.inc({ type: event.type });
    const room = `room:${event.roomId}`;
    const peerChange = voicePeerChange(event);
    if (peerChange) {
      for (const socket of io.sockets.sockets.values()) {
        const grant = socket.data as SocketGrant;
        if (grant.roomId === event.roomId) updatePeers(grant, peerChange);
      }
    }
    const recipient = privateTo(event);
    if (recipient) {
      io.local.to(memberRoom(event.roomId, recipient)).emit('room-event', event);
      return;
    }
    const { relayed: forRoom, skipped } = hiddenFrom(event);
    io.local
      .to(room)
      .except(skipped.map((id) => `user:${id}`))
      .emit('room-event', forRoom);
    const memberId = departedMember(event);
    if (!memberId) return;
    void io.local
      .in(room)
      .fetchSockets()
      .then((inRoom) => {
        for (const socket of inRoom) {
          if ((socket.data as { userId?: string }).userId === memberId) socket.disconnect(true);
        }
      });
  });
  await events.subscribe(roomEventsChannel, userEventsChannel);

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject).listen(port, () => resolve());
  });
  const metrics: MetricsServer | undefined = env.METRICS_PORT
    ? await startMetricsServer(env.METRICS_PORT, registry)
    : undefined;
  const listening = (http.address() as AddressInfo).port;
  logger.log({ event: 'realtime-listening', port: listening, metrics: Boolean(metrics) }, context);

  return {
    port: listening,
    async close() {
      await io.close();
      await metrics?.close();
      for (const client of [redis, adapterPub, adapterSub, events]) client.disconnect();
    },
  };
}
