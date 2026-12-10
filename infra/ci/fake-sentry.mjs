import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';

const envelopes = [];

function lineEnd(body, from) {
  const newline = body.indexOf(0x0a, from);
  return newline === -1 ? body.length : newline;
}

function parseEnvelope(body) {
  let end = lineEnd(body, 0);
  const header = JSON.parse(body.subarray(0, end).toString('utf8'));
  const items = [];
  while (end + 1 < body.length) {
    const headerEnd = lineEnd(body, end + 1);
    const itemHeader = JSON.parse(body.subarray(end + 1, headerEnd).toString('utf8'));
    end =
      itemHeader.length === undefined
        ? lineEnd(body, headerEnd + 1)
        : headerEnd + 1 + itemHeader.length;
    const payload = body.subarray(headerEnd + 1, end).toString('utf8');
    items.push({ header: itemHeader, payload: JSON.parse(payload) });
  }
  return { header, items };
}

const server = createServer((request, response) => {
  response.setHeader('access-control-allow-origin', '*');
  if (request.method === 'GET' && request.url === '/envelopes') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(envelopes));
    return;
  }
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    const raw = Buffer.concat(chunks);
    const body = request.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw;
    if (request.method === 'POST' && /^\/api\/[^/]+\/envelope\/?(\?|$)/.test(request.url ?? '')) {
      envelopes.push(parseEnvelope(body));
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{}');
      return;
    }
    response.writeHead(404);
    response.end();
  });
});

server.listen(Number(process.argv[2] ?? 0), () => {
  console.log(`fake-sentry listening on ${server.address().port}`);
});
