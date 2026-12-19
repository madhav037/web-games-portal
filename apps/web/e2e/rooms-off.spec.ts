import { type APIRequestContext, expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { linkMailedTo, uniqueEmail } from './sign-in-steps';
import { apiBaseUrl } from './site';

test.beforeEach(blockGameHosts);

const fromIp = { 'x-forwarded-for': `198.18.0.${Math.floor(Math.random() * 250)}` };

async function roomMadeThroughTheApi(request: APIRequestContext): Promise<string> {
  const email = uniqueEmail('rooms-off');
  await request.post(`${apiBaseUrl}/v1/auth/email-link`, {
    data: { email, ageConfirmed: true },
    headers: fromIp,
  });
  const token = new URL(await linkMailedTo(request, email)).searchParams.get('token');
  const confirmed = await request.post(`${apiBaseUrl}/v1/auth/email-link/confirm`, {
    data: { token },
    headers: fromIp,
  });
  const cookie = confirmed.headers()['set-cookie']?.split(';')[0] ?? '';
  const room = await request.post(`${apiBaseUrl}/v1/rooms`, {
    data: { gameSlug: 'golf-orbit' },
    headers: { ...fromIp, cookie },
  });
  expect(room.status()).toBe(201);
  return ((await room.json()) as { data: { code: string } }).data.code;
}

test('with FRIEND_ROOMS off the Game page has no Play with friends button', async ({ page }) => {
  await page.goto('/game/golf-orbit');

  await expect(page.getByRole('button', { name: 'Play this with me' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play with friends' })).toHaveCount(0);
});

test('with FRIEND_ROOMS off a real room link shows the Game not-found page', async ({
  page,
  request,
}) => {
  const code = await roomMadeThroughTheApi(request);

  const response = await page.goto(`/r/${code}`);

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This game has left the arcade');
});
