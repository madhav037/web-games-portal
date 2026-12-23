import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import type { GamesLike } from '@wgp/api-contract';
import { answerSentence } from '../lib/games-like';
import { linkName } from './accessible-name';
import { minIndexableTagGames } from '../lib/seo';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

const devices = { both: 'Phone and PC', phone: 'Phone and tablet', pc: 'PC only' } as const;

async function tileValleyAnswer(request: APIRequestContext) {
  const response = await request.get(`${apiBaseUrl}/v1/games/tile-valley/games-like`);
  return ((await response.json()) as { data: GamesLike }).data;
}

const closeMatches = (page: Page) =>
  page.getByRole('main').getByRole('link').filter({ hasText: 'Shares ' });

async function openTileValley(page: Page, request: APIRequestContext): Promise<GamesLike> {
  let answer = await tileValleyAnswer(request);
  await expect(async () => {
    answer = await tileValleyAnswer(request);
    const response = await page.goto('/games-like/tile-valley');
    expect(response?.status()).toBe(200);
    expect(
      await closeMatches(page).evaluateAll((links) =>
        links.map((link) => link.getAttribute('href')),
      ),
    ).toEqual(answer.games.map(({ slug }) => `/game/${slug}`));
  }).toPass({ timeout: 15_000 });
  return answer;
}

function browseMoreHrefs({ game }: GamesLike): string[] {
  return [
    ...game.categories.map(({ slug }) => `/category/${slug}`),
    ...game.tags
      .filter(({ gameCount }) => gameCount >= minIndexableTagGames)
      .map(({ slug }) => `/tag/${slug}`),
  ];
}

test.beforeEach(blockGameHosts);

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a Games like page shows its heading, a way back to the Game and its close matches in the first HTML', async ({
    page,
    request,
  }) => {
    const matches = (await openTileValley(page, request)).games;
    expect(matches.length).toBeGreaterThan(0);

    const tiles = closeMatches(page);
    expect(
      await tiles.evaluateAll((links) =>
        links.map((link) => [link.getAttribute('href'), link.textContent]),
      ),
    ).toEqual(matches.map(({ slug, title }) => [`/game/${slug}`, expect.stringContaining(title)]));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Games like Tile Valley');
    await expect(page.getByRole('link', { name: 'Back to Tile Valley' })).toHaveAttribute(
      'href',
      '/game/tile-valley',
    );
    await expect(tiles.first()).toContainText('Closest match');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('each tile shows what it shares with the Game and where it plays, from the API answer', async ({
    page,
    request,
  }) => {
    const { games } = await openTileValley(page, request);

    const tiles = closeMatches(page);
    for (const [index, game] of games.entries()) {
      const categories = game.sharedCategories.map(({ name }) => name).join(', ');
      const tags = game.sharedTags.map(({ name }) => name).join(', ');
      const shared = [categories, tags].filter(Boolean).join(' · ');
      expect(shared.length, game.slug).toBeGreaterThan(0);
      if (categories) {
        await expect(tiles.nth(index).locator('b')).toHaveText(categories);
      }
      const where =
        game.playsOnPhone && game.playsOnPc
          ? devices.both
          : game.playsOnPhone
            ? devices.phone
            : devices.pc;
      await expect(tiles.nth(index)).toContainText(`Shares ${shared}${where}`);
    }
  });

  test('the answer sentence names the first three Games and what they share, in the first HTML', async ({
    page,
    request,
  }) => {
    const answer = await openTileValley(page, request);
    const firstThree = answer.games.slice(0, 3).map(({ title }) => title);
    expect(firstThree).toHaveLength(3);

    const sentence = page.getByRole('main').locator('header p');
    await expect(sentence).toHaveText(answerSentence(answer));
    await expect(sentence).toContainText(
      `The closest matches to Tile Valley on Playnest are ${new Intl.ListFormat('en').format(firstThree)}: they share its `,
    );
    const sharedByFirstThree = answer.games
      .slice(0, 3)
      .flatMap(({ sharedCategories, sharedTags }) => [...sharedCategories, ...sharedTags])
      .map(({ name }) => name);
    const named = (await sentence.textContent())?.split(': they share ')[1] ?? '';
    expect(sharedByFirstThree.some((name) => named.includes(name))).toBe(true);
  });

  test('Browse more links every Category of the Game and only its indexable Tags', async ({
    page,
    request,
  }) => {
    const answer = await tileValleyAnswer(request);
    expect(
      answer.game.tags.some(({ gameCount }) => gameCount < minIndexableTagGames),
      'the sample Game has a thin Tag to leave out',
    ).toBe(true);

    await page.goto('/games-like/tile-valley');

    const links = page.getByRole('navigation', { name: 'Browse more' }).getByRole('link');
    const hrefs = await links.evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute('href')),
    );
    expect(hrefs).toEqual(browseMoreHrefs(answer));
    await expect(links).toHaveText([
      ...answer.game.categories.map(({ name }) => name),
      ...answer.game.tags
        .filter(({ gameCount }) => gameCount >= minIndexableTagGames)
        .map(({ name }) => `${name.charAt(0).toUpperCase()}${name.slice(1)} games`),
    ]);
  });

  test('the page holds only the heading with the way back and the answer, the closest match, the others and Browse more', async ({
    page,
    request,
  }) => {
    const answer = await openTileValley(page, request);

    const main = page.getByRole('main');
    await expect(main.getByRole('heading')).toHaveText([
      'Games like Tile Valley',
      'Also close',
      'Browse more',
    ]);
    await expect(main.locator('p')).toHaveText([answerSentence(answer)]);
    await expect(main.getByRole('list')).toHaveCount(2);
    await expect(main.locator(':scope > :not(script)')).toHaveCount(4);
    await expect(main.locator('details, dl, table, article, aside, blockquote')).toHaveCount(0);
  });
});

test('the keyboard reaches every tile and Browse more link, and each tile is read with its shares line', async ({
  page,
  request,
}) => {
  const answer = await openTileValley(page, request);
  const expected = [
    `/game/tile-valley`,
    ...answer.games.map(({ slug }) => `/game/${slug}`),
    ...browseMoreHrefs(answer),
  ];

  const tiles = closeMatches(page);
  for (const [index, { title }] of answer.games.entries()) {
    const name = await linkName(tiles.nth(index));
    const afterBadge = index === 0 ? name.slice('Closest match'.length).trimStart() : name;
    if (index === 0) expect(name.startsWith('Closest match')).toBe(true);
    expect(afterBadge.startsWith(title)).toBe(true);
    expect(afterBadge.slice(title.length).trimStart().startsWith('Shares ')).toBe(true);
  }
  const reached: string[] = [];
  for (let press = 0; press < 200 && reached.length < expected.length; press += 1) {
    await page.keyboard.press('Tab');
    const href = await page.evaluate(() => {
      const focused = document.activeElement;
      return focused instanceof HTMLAnchorElement && focused.closest('main')
        ? focused.getAttribute('href')
        : null;
    });
    if (href && reached.at(-1) !== href) reached.push(href);
  }
  expect(reached).toEqual(expected);
});

for (const [slug, title] of [
  ['box-stacker', 'Box Stacker'],
  ['no-such-game', 'No Such Game'],
]) {
  test(`a Games like page for ${slug} shows the Game not-found page`, async ({ page }) => {
    const response = await page.goto(`/games-like/${slug}`);

    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${title} has left the arcade`,
    );
  });
}
