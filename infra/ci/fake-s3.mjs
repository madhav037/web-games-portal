import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export function startFakeS3(port = 0) {
  const objects = new Map();
  const writes = [];
  let failures = 0;

  function answerWrite(request, response, path, body) {
    if (!request.headers.authorization?.startsWith('AWS4-HMAC-SHA256 ')) {
      response.writeHead(403).end();
      return;
    }
    if (failures > 0) {
      failures -= 1;
      response.writeHead(500).end();
      return;
    }
    objects.set(path, {
      body,
      contentType: request.headers['content-type'] ?? 'application/octet-stream',
      cacheControl: request.headers['cache-control'] ?? null,
    });
    writes.push(path);
    response.writeHead(200).end();
  }

  function answerRead(request, response, path) {
    const object = objects.get(path);
    if (!object) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'content-type': object.contentType,
      'content-length': object.body.length,
      ...(object.cacheControl ? { 'cache-control': object.cacheControl } : {}),
    });
    response.end(request.method === 'HEAD' ? undefined : object.body);
  }

  const server = createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const { pathname } = new URL(request.url ?? '/', 'http://fake-s3');
      const [, failCount] = /^\/__fake\/fail\/(\d+)$/.exec(pathname) ?? [];
      if (request.method === 'POST' && failCount) {
        failures += Number(failCount);
        response.writeHead(204).end();
        return;
      }
      if (request.method === 'GET' && pathname === '/__fake/objects') {
        const data = [...objects].map(([path, { body, contentType, cacheControl }]) => ({
          path,
          contentType,
          cacheControl,
          size: body.length,
        }));
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ data }));
        return;
      }
      const path = decodeURIComponent(pathname.slice(1));
      if (request.method === 'PUT') {
        answerWrite(request, response, path, Buffer.concat(chunks));
        return;
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        answerRead(request, response, path);
        return;
      }
      response.writeHead(405).end();
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: bound } = server.address();
      resolve({
        url: `http://127.0.0.1:${bound}`,
        objects,
        writes,
        failNext: (count = 1) => void (failures += count),
        stop: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const fake = await startFakeS3(Number(process.argv[2] ?? 3007));
  console.log(`Fake S3 on ${fake.url}`);
}
