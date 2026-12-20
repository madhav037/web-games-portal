import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const route = /^\/v1\/turn\/keys\/([^/]+)\/credentials\/generate-ice-servers$/;

export function startFakeCloudflareTurn({
  keyId = 'fake-turn-key',
  apiToken = 'fake-turn-token',
  port = 0,
} = {}) {
  const requests = [];
  const failures = [];
  let delayMs = 0;
  let issued = 0;
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const match = route.exec(new URL(request.url ?? '/', 'http://fake-cloudflare').pathname);
      if (request.method !== 'POST' || !match) return response.writeHead(404).end();
      requests.push({
        keyId: match[1],
        authorization: request.headers.authorization,
        body: JSON.parse(body || '{}'),
      });
      const answer = (status, payload) => {
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
      };
      const reply = () => {
        const failure = failures.shift();
        if (failure) return answer(failure.status, failure.body);
        if (match[1] !== keyId || request.headers.authorization !== `Bearer ${apiToken}`) {
          return answer(401, { success: false, errors: [{ message: 'unauthorized' }] });
        }
        issued += 1;
        return answer(201, {
          iceServers: [
            { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
            {
              urls: [
                'turn:turn.cloudflare.com:3478?transport=udp',
                'turn:turn.cloudflare.com:53?transport=udp',
                'turn:turn.cloudflare.com:3478?transport=tcp',
                'turns:turn.cloudflare.com:5349?transport=tcp',
                'turns:turn.cloudflare.com:443?transport=tcp',
              ],
              username: `fake-username-${issued}`,
              credential: `fake-credential-${issued}`,
            },
          ],
        });
      };
      if (delayMs > 0) setTimeout(reply, delayMs);
      else reply();
    });
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: bound } = server.address();
      resolve({
        url: `http://127.0.0.1:${bound}`,
        keyId,
        apiToken,
        requests,
        failNext: (
          status = 500,
          body = { success: false, errors: [{ message: 'fake failure' }] },
        ) => void failures.push({ status, body }),
        delay: (ms) => void (delayMs = ms),
        stop: () =>
          new Promise((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const fake = await startFakeCloudflareTurn({ port: Number(process.argv[2] ?? 3010) });
  console.log(`Fake Cloudflare TURN on ${fake.url}`);
}
