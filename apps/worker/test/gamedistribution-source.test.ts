import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { gamedistributionCatalogSource } from '../src/feed-sync/gamedistribution-source.js';

type Answer = (url: URL, response: ServerResponse) => void;

function entries(md5s: string[]) {
  return md5s.map((Md5) => ({ Md5, Title: `Game ${Md5}` }));
}

function withIds(md5s: string[]) {
  return entries(md5s).map((entry) => ({ ...entry, id: entry.Md5 }));
}

function sendPage(response: ServerResponse, page: unknown, status = 200): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(page));
}

describe('GameDistribution catalog source', () => {
  let server: Server | undefined;
  const requests: URL[] = [];

  async function fakeGamedistribution(answer: Answer): Promise<string> {
    server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', `http://${request.headers.host ?? ''}`);
      requests.push(url);
      answer(url, response);
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v2.0/rss/All/`;
  }

  function pagedList(pages: unknown[][]): Answer {
    return (url, response) =>
      sendPage(response, pages[Number(url.searchParams.get('page')) - 1] ?? []);
  }

  afterEach(async () => {
    requests.length = 0;
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
    server = undefined;
  });

  it('asks for every Game 100 per page from page 1 until a page comes back empty', async () => {
    const url = await fakeGamedistribution(pagedList([entries(['a1', 'a2']), entries(['a3'])]));

    const downloaded = await gamedistributionCatalogSource(url)();

    expect(requests.map((request) => request.pathname)).toEqual(
      Array(3).fill('/api/v2.0/rss/All/'),
    );
    expect(requests.map((request) => Object.fromEntries(request.searchParams))).toEqual(
      [1, 2, 3].map((page) => ({
        collection: 'all',
        categories: 'All',
        tags: 'All',
        subType: 'all',
        type: 'all',
        mobile: 'all',
        rewarded: 'all',
        amount: '100',
        page: String(page),
        format: 'json',
      })),
    );
    expect(downloaded).toEqual(withIds(['a1', 'a2', 'a3']));
  });

  it('gives every entry an id copied from its Md5 and keeps the first entry of a repeated Md5', async () => {
    const url = await fakeGamedistribution(
      pagedList([entries(['a1', 'a2']), [{ Md5: 'a2', Title: 'Again' }, ...entries(['a3'])]]),
    );

    expect(await gamedistributionCatalogSource(url)()).toEqual(withIds(['a1', 'a2', 'a3']));
  });

  it('passes an entry without an Md5 through without an id', async () => {
    const url = await fakeGamedistribution(pagedList([[{ Title: 'No key' }, ...entries(['a1'])]]));

    expect(await gamedistributionCatalogSource(url)()).toEqual([
      { Title: 'No key' },
      ...withIds(['a1']),
    ]);
  });

  it('returns an empty download when the first page is empty', async () => {
    const url = await fakeGamedistribution(pagedList([]));

    expect(await gamedistributionCatalogSource(url)()).toEqual([]);
    expect(requests).toHaveLength(1);
  });

  it('fails when a page answers a non-2xx status', async () => {
    const url = await fakeGamedistribution((url, response) =>
      url.searchParams.get('page') === '2'
        ? sendPage(response, { error: 'busy' }, 503)
        : sendPage(response, entries(['a1'])),
    );

    await expect(gamedistributionCatalogSource(url)()).rejects.toThrow(
      'GameDistribution feed answered HTTP 503 on page 2',
    );
  });

  it.each([
    ['an object', { items: [] }],
    ['null', null],
    ['text', 'none'],
  ])('fails on a page that is %s instead of a list', async (_, page) => {
    const url = await fakeGamedistribution((_url, response) => sendPage(response, page));

    await expect(gamedistributionCatalogSource(url)()).rejects.toThrow(
      'GameDistribution feed sent an unexpected page 1',
    );
  });

  it('fails instead of looping when the list never ends', async () => {
    const url = await fakeGamedistribution((url, response) =>
      sendPage(response, entries([`p${url.searchParams.get('page') ?? ''}`])),
    );

    await expect(gamedistributionCatalogSource(url)()).rejects.toThrow(
      'GameDistribution feed did not end within 1000 pages',
    );
    expect(requests).toHaveLength(1000);
  }, 30_000);
});
