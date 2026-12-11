import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fakeGamePages } from './fake-game-pages.mjs';

const [catalogPath, port, pageSize = '5'] = process.argv.slice(2);
const games = JSON.parse(readFileSync(catalogPath, 'utf8'));
const perPage = Number(pageSize);
const lastPage = Math.max(1, Math.ceil(games.length / perPage));
const gamePageUrl = /^https:\/\/play\.gamepix\.com\/([^/]+)\/embed$/;
const gamePagePath = /^\/([^/]+)\/embed$/;
const gamePages = fakeGamePages(
  games.flatMap((game) => gamePageUrl.exec(game.url ?? '')?.slice(1) ?? []),
  games.flatMap((game) => [game.image, game.banner_image].filter(Boolean)),
);

createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const [, gameSlug] = gamePagePath.exec(url.pathname) ?? [];
  if (request.method === 'GET' && gameSlug) {
    gamePages.answer(gameSlug, response);
    return;
  }
  if (gamePages.handleSwitch(request, url.pathname, response)) {
    return;
  }
  if (gamePages.answerImage(request, url.pathname, response)) {
    return;
  }
  const page = Number(url.searchParams.get('page') ?? '1');
  const pageUrl = (number) => {
    url.searchParams.set('page', String(number));
    return url.href;
  };
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(
    JSON.stringify({
      version: 'https://jsonfeed.org/version/1.1',
      title: 'Fake GamePix',
      home_page_url: url.origin,
      feed_url: pageUrl(1),
      next_url: page < lastPage ? pageUrl(page + 1) : null,
      first_page_url: pageUrl(1),
      last_page_url: pageUrl(lastPage),
      items: games.slice((page - 1) * perPage, page * perPage),
    }),
  );
}).listen(Number(port));
