import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export function startFakeResend(port = 0) {
  const emails = [];
  let failures = 0;
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const url = new URL(request.url ?? '/', 'http://fake-resend');
      if (request.method === 'POST' && url.pathname === '/emails') {
        if (failures > 0) {
          failures -= 1;
          response.writeHead(500, { 'content-type': 'application/json' });
          return response.end(JSON.stringify({ message: 'fake failure' }));
        }
        if (!request.headers.authorization?.startsWith('Bearer ')) {
          response.writeHead(401, { 'content-type': 'application/json' });
          return response.end(JSON.stringify({ message: 'missing key' }));
        }
        const email = JSON.parse(body);
        emails.push(email);
        response.writeHead(200, { 'content-type': 'application/json' });
        return response.end(JSON.stringify({ id: `fake-${emails.length}` }));
      }
      if (request.method === 'GET' && url.pathname === '/emails') {
        const to = url.searchParams.get('to');
        const sent = emails.filter((email) => !to || email.to.includes(to));
        response.writeHead(200, { 'content-type': 'application/json' });
        return response.end(JSON.stringify({ data: sent }));
      }
      response.writeHead(404).end();
    });
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: bound } = server.address();
      resolve({
        url: `http://127.0.0.1:${bound}`,
        emails,
        failNext: (count = 1) => void (failures += count),
        stop: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const fake = await startFakeResend(Number(process.argv[2] ?? 3003));
  console.log(`Fake Resend on ${fake.url}`);
}
