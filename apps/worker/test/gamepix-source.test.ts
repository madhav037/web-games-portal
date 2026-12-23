import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { gamepixCatalogSource } from '../src/feed-sync/gamepix-source.js';

type Answer = (url: URL, response: ServerResponse, origin: string) => void;

function items(ids: number[]) {
  return ids.map((id) => ({ id, title: `Game ${id}` }));
}

function sendPage(response: ServerResponse, page: unknown, status = 200): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(page));
}

function feedPage(origin: string, pageItems: unknown[], nextPage?: number) {
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'GamePix',
    home_page_url: 'https://www.gamepix.com',
    feed_url: `${origin}/v2/json`,
    next_url: nextPage ? `${origin}/v2/json?sid=test-sid&pagination=96&page=${nextPage}` : null,
    first_page_url: `${origin}/v2/json?sid=test-sid&pagination=96&page=1`,
    last_page_url: `${origin}/v2/json?sid=test-sid&pagination=96&page=3`,
    items: pageItems,
  };
}

describe('GamePix catalog source', () => {
  let server: Server | undefined;
  const requests: URL[] = [];

  async function fakeGamepix(answer: Answer): Promise<string> {
    server = createServer((request, response) => {
      const origin = `http://${request.headers.host ?? ''}`;
      const url = new URL(request.url ?? '/', origin);
      requests.push(url);
      answer(url, response, origin);
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/v2/json`;
  }

  function pagedFeed(pages: unknown[][]): Answer {
    return (url, response, origin) => {
      const page = Number(url.searchParams.get('page'));
      sendPage(
        response,
        feedPage(origin, pages[page - 1] ?? [], page < pages.length ? page + 1 : undefined),
      );
    };
  }

  afterEach(async () => {
    requests.length = 0;
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
    server = undefined;
  });

  it('asks for page 1 with the sid and 96 per page, then follows next_url to the last page', async () => {
    const pages = [items([1, 2, 3]), items([4, 5, 6]), items([7])];
    const url = await fakeGamepix(pagedFeed(pages));

    const downloaded = await gamepixCatalogSource(url, 'test-sid')();

    expect(requests.map((request) => request.search)).toEqual([
      '?sid=test-sid&pagination=96&page=1',
      '?sid=test-sid&pagination=96&page=2',
      '?sid=test-sid&pagination=96&page=3',
    ]);
    expect(downloaded).toEqual(pages.flat());
  });

  it('keeps the first entry of an id repeated across pages', async () => {
    const pages = [items([1, 2]), [{ id: '2', title: 'Again' }, ...items([3])]];
    const url = await fakeGamepix(pagedFeed(pages));

    const downloaded = await gamepixCatalogSource(url, 'test-sid')();

    expect(downloaded).toEqual(items([1, 2, 3]));
  });

  it('fails when a page answers a non-2xx status', async () => {
    const url = await fakeGamepix((url, response, origin) => {
      if (url.searchParams.get('page') === '2') {
        sendPage(response, { error: 'busy' }, 503);
        return;
      }
      sendPage(response, feedPage(origin, items([1]), 2));
    });

    await expect(gamepixCatalogSource(url, 'test-sid')()).rejects.toThrow(
      'GamePix feed answered HTTP 503 on page 2',
    );
  });

  it.each([
    ['no items', { version: 'https://jsonfeed.org/version/1.1', next_url: null }],
    ['items that are not a list', { items: {}, next_url: null }],
    ['a next_url that is not text', { items: [], next_url: 2 }],
    ['not an object', [1, 2]],
  ])('fails on a page with %s', async (_, page) => {
    const url = await fakeGamepix((_url, response) => sendPage(response, page));

    await expect(gamepixCatalogSource(url, 'test-sid')()).rejects.toThrow(
      'GamePix feed sent an unexpected page 1',
    );
  });

  it('fails on an empty page before the last one', async () => {
    const url = await fakeGamepix(pagedFeed([items([1]), [], items([3])]));

    await expect(gamepixCatalogSource(url, 'test-sid')()).rejects.toThrow(
      'GamePix feed sent an empty page 2 before its last page',
    );
  });

  it('fails without fetching a next_url on another origin', async () => {
    const url = await fakeGamepix((_url, response, origin) => {
      const page = feedPage(origin, items([1]), 2);
      sendPage(response, { ...page, next_url: 'http://localhost:1/v2/json?page=2' });
    });

    await expect(gamepixCatalogSource(url, 'test-sid')()).rejects.toThrow(
      'GamePix feed sent a next_url off its origin on page 1',
    );
    expect(requests).toHaveLength(1);
  });

  it('fails instead of looping when next_url points back to a page it already fetched', async () => {
    const url = await fakeGamepix((requested, response, origin) => {
      const page = Number(requested.searchParams.get('page'));
      sendPage(response, feedPage(origin, items([page]), page === 1 ? 2 : 1));
    });

    await expect(gamepixCatalogSource(url, 'test-sid')()).rejects.toThrow(
      'GamePix feed sent a next_url it already sent on page 2',
    );
    expect(requests).toHaveLength(2);
  }, 10_000);
});
