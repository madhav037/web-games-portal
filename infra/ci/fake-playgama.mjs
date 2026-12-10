import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [catalogPath, port] = process.argv.slice(2);
const games = JSON.parse(readFileSync(catalogPath, 'utf8'));
const gamePagePrefix = '/export/game/';
const gamePageSlugs = new Set(
  games.map((game) => new URL(game.gameURL).pathname.slice(gamePagePrefix.length)),
);
const brokenSlugs = new Set();

function answerGamePage(slug, response) {
  if (!gamePageSlugs.has(slug) || brokenSlugs.has(slug)) {
    response.writeHead(404, { 'content-type': 'text/html' });
    response.end('<!doctype html><title>Not found</title>');
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html' });
  response.end(`<!doctype html><title>${slug}</title><canvas></canvas>`);
}

function switchGamePage(path, response) {
  const [, slug, state] = /^\/__fake\/games\/([^/]+)\/(broken|fixed)$/.exec(path) ?? [];
  const slugs = slug === 'all' ? [...gamePageSlugs] : [slug];
  if (!slugs.every((each) => gamePageSlugs.has(each))) {
    response.writeHead(404);
    response.end();
    return;
  }
  for (const each of slugs) {
    if (state === 'broken') {
      brokenSlugs.add(each);
    } else {
      brokenSlugs.delete(each);
    }
  }
  response.writeHead(204);
  response.end();
}

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://fake-playgama');
  if (request.method === 'GET' && pathname.startsWith(gamePagePrefix)) {
    answerGamePage(pathname.slice(gamePagePrefix.length), response);
    return;
  }
  if (request.method === 'POST' && pathname.startsWith('/__fake/games/')) {
    switchGamePage(pathname, response);
    return;
  }
  let body = '';
  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    const { offset, limit } = JSON.parse(body).pagination;
    response.writeHead(201, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({ games: games.slice(offset, offset + limit), totalCount: games.length }),
    );
  });
}).listen(Number(port));
