import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fakeGamePages } from './fake-game-pages.mjs';

const [catalogPath, port] = process.argv.slice(2);
const games = JSON.parse(readFileSync(catalogPath, 'utf8'));
const gamePagePrefix = '/export/game/';
const gamePages = fakeGamePages(
  games.map((game) => new URL(game.gameURL).pathname.slice(gamePagePrefix.length)),
  games.flatMap((game) => game.images ?? []),
);

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://fake-playgama');
  if (request.method === 'GET' && pathname.startsWith(gamePagePrefix)) {
    gamePages.answer(pathname.slice(gamePagePrefix.length), response);
    return;
  }
  if (gamePages.handleSwitch(request, pathname, response)) {
    return;
  }
  if (gamePages.answerImage(request, pathname, response)) {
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
