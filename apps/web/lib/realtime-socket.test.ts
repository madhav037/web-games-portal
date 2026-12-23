import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openRealtimeSocket, type RealtimeSocket } from './realtime-socket';

const websocketGuid = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

let server: Server;
let upgrades = 0;
let socket: RealtimeSocket | undefined;

beforeEach(async () => {
  upgrades = 0;
  server = createServer();
  server.on('upgrade', (request, connection) => {
    upgrades += 1;
    const accept = createHash('sha1')
      .update(`${String(request.headers['sec-websocket-key'])}${websocketGuid}`)
      .digest('base64');
    connection.end(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
});

afterEach(async () => {
  socket?.close();
  socket = undefined;
  server.closeAllConnections();
  await new Promise((closed) => server.close(closed));
});

it('tells the page at once and tries again when the connection drops before the handshake ends', async () => {
  const { port } = server.address() as AddressInfo;
  const onDisconnect = vi.fn();
  socket = await openRealtimeSocket(
    () => Promise.resolve({ ticket: 'ticket', url: `http://127.0.0.1:${port}` }),
    'room-event',
    { onConnect: vi.fn(), onDisconnect, onEvent: vi.fn() },
  );

  await vi.waitFor(() => expect(onDisconnect).toHaveBeenCalledOnce(), { timeout: 1_000 });
  await vi.waitFor(() => expect(upgrades).toBeGreaterThan(1), { timeout: 3_000 });
});
