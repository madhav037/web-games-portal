import { type APIRequestContext, expect } from '@playwright/test';
import { linkMailedTo, uniqueEmail } from './sign-in-steps';

export const randomIp = () =>
  `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join('.')}`;

export async function signedInCookie(
  request: APIRequestContext,
  baseURL: string,
  email = uniqueEmail('html'),
  clientIp = randomIp(),
): Promise<string> {
  const headers = { origin: baseURL, 'x-forwarded-for': clientIp };
  const asked = await request.post('/v1/auth/email-link', {
    headers,
    data: { email, ageConfirmed: true },
  });
  expect(asked.status()).toBe(202);
  const token = new URL(await linkMailedTo(request, email)).searchParams.get('token');
  const confirmed = await request.post('/v1/auth/email-link/confirm', {
    headers,
    data: { token },
  });
  expect(confirmed.status()).toBe(204);
  const cookie = confirmed
    .headersArray()
    .find(
      ({ name, value }) =>
        name.toLowerCase() === 'set-cookie' && value.startsWith('__Host-session='),
    );
  return cookie?.value.split(';')[0] ?? '';
}

const flightChunk = /<script>self\.__next_f\.push\(\[1,"([^]*?)"\]\)<\/script>/g;

export const comparable = (html: string) => {
  const flight = [...html.matchAll(flightChunk)].map(([, chunk]) => chunk).join('');
  return [
    ...html.replace(flightChunk, '').split('<'),
    ...flight.replace(/\$L?[0-9a-f]+(?::\w+)*/g, '$').split(/\\n|[0-9a-f]{1,3}:(?:T[0-9a-f]+,)?/),
  ]
    .map((part) => part.replace(/\$L?[0-9a-f]+\b/g, '$').replace(/\b([SBP]):\d+\b/g, '$1:'))
    .sort();
};
