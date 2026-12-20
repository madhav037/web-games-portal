import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fakeGamePages } from './fake-game-pages.mjs';

const [catalogPath, port, pageSize = '5'] = process.argv.slice(2);
const games = JSON.parse(readFileSync(catalogPath, 'utf8'));
const perPage = Number(pageSize);
const gamePages = fakeGamePages(
  [],
  games.flatMap((game) => game.Asset ?? []),
);

createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  if (gamePages.answerImage(request, url.pathname, response)) {
    return;
  }
  const page = Number(url.searchParams.get('page') ?? '1');
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(JSON.stringify(games.slice((page - 1) * perPage, page * perPage)));
}).listen(Number(port));
