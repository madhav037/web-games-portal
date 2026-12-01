import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { type PlaygamaEntry, playgamaCatalogSource } from '../src/feed-sync/playgama-source.js';

interface ExportRequest {
  pagination: { limit: number; offset: number };
  sort: { type: string };
}

type Answer = (request: ExportRequest, response: ServerResponse) => void;

function entries(ids: number[]) {
  return ids.map((id) => ({ id: String(id), title: `Game ${id}` }));
}

function idsFrom(from: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => from - index);
}

describe('Playgama catalog source', () => {
  let server: Server | undefined;
  const requests: ExportRequest[] = [];

  async function fakePlaygama(answer: Answer): Promise<string> {
    server = createServer((request: IncomingMessage, response: ServerResponse) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        const exportRequest = JSON.parse(body) as ExportRequest;
        requests.push(exportRequest);
        answer(exportRequest, response);
      });
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/export`;
  }

  function sendPage(response: ServerResponse, games: unknown[], totalCount: number): void {
    response.writeHead(201, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ games, totalCount }));
  }

  afterEach(async () => {
    requests.length = 0;
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
    server = undefined;
  });

  it('pages the export newest-first in pages of 1,000 until it has totalCount entries', async () => {
    const catalog = entries(idsFrom(5000, 2001));
    const url = await fakePlaygama(({ pagination }, response) =>
      sendPage(
        response,
        catalog.slice(pagination.offset, pagination.offset + pagination.limit),
        catalog.length,
      ),
    );

    const downloaded = await playgamaCatalogSource(url)();

    expect(requests).toEqual([
      { pagination: { limit: 1000, offset: 0 }, sort: { type: 'created_at' } },
      { pagination: { limit: 1000, offset: 1000 }, sort: { type: 'created_at' } },
      { pagination: { limit: 1000, offset: 2000 }, sort: { type: 'created_at' } },
    ]);
    expect(downloaded).toEqual(catalog);
  });

  it('drops an id repeated across pages', async () => {
    const pages = [entries(idsFrom(3000, 1000)), entries(idsFrom(2001, 1000))];
    const url = await fakePlaygama(({ pagination }, response) =>
      sendPage(response, pages[pagination.offset / 1000] ?? [], 2000),
    );

    const downloaded = await playgamaCatalogSource(url)();

    expect(downloaded).toHaveLength(1999);
    expect(downloaded.map((entry) => (entry as PlaygamaEntry).id)).toEqual(
      idsFrom(3000, 1999).map(String),
    );
  });

  it('passes entries without a usable id through for the sync to skip and de-dupes the rest', async () => {
    const page = [
      null,
      'not an entry',
      { title: 'No id' },
      { title: 'No id either' },
      { id: { nested: true }, title: 'Object id' },
      { id: 7, title: 'Number id' },
      { id: '7', title: 'Same id as a string' },
      { id: '8', title: 'Game 8' },
      { id: '8', title: 'Game 8 again' },
    ];
    const url = await fakePlaygama((_, response) => sendPage(response, page, page.length));

    const downloaded = await playgamaCatalogSource(url)();

    expect(downloaded).toEqual([
      null,
      'not an entry',
      { title: 'No id' },
      { title: 'No id either' },
      { id: { nested: true }, title: 'Object id' },
      { id: 7, title: 'Number id' },
      { id: '8', title: 'Game 8' },
    ]);
  });

  it('fails the download when Playgama answers with an error', async () => {
    const url = await fakePlaygama(({ pagination }, response) => {
      if (pagination.offset === 0) {
        sendPage(response, entries(idsFrom(3000, 1000)), 1500);
        return;
      }
      response.writeHead(502).end();
    });

    await expect(playgamaCatalogSource(url)()).rejects.toThrow(/502/);
  });

  it('fails the download when a page is empty before totalCount entries arrived', async () => {
    const url = await fakePlaygama(({ pagination }, response) =>
      sendPage(response, pagination.offset === 0 ? entries(idsFrom(3000, 1000)) : [], 3091),
    );

    await expect(playgamaCatalogSource(url)()).rejects.toThrow(/stopped at 1000 of 3091/);
  });

  it('fails the download when the first page is empty but totalCount is not', async () => {
    const url = await fakePlaygama((_, response) => sendPage(response, [], 3091));

    await expect(playgamaCatalogSource(url)()).rejects.toThrow(/stopped at 0 of 3091/);
  });

  it('returns an empty download when Playgama reports an empty catalog', async () => {
    const url = await fakePlaygama((_, response) => sendPage(response, [], 0));

    expect(await playgamaCatalogSource(url)()).toEqual([]);
  });

  it.each([
    ['without games', { totalCount: 5 }],
    ['without totalCount', { games: [] }],
    ['with a fractional totalCount', { games: [], totalCount: 1.5 }],
    ['that is not an object', 'busy'],
  ])('fails the download on a page %s', async (_, page) => {
    const url = await fakePlaygama((_request, response) => {
      response.writeHead(201, { 'content-type': 'application/json' });
      response.end(JSON.stringify(page));
    });

    await expect(playgamaCatalogSource(url)()).rejects.toThrow(/unexpected page at offset 0/);
  });

  it('fails the download when Playgama cannot be reached', async () => {
    const url = await fakePlaygama(() => undefined);
    await new Promise((resolve) => server?.close(resolve));
    server = undefined;

    await expect(playgamaCatalogSource(url)()).rejects.toThrow();
  });
});
