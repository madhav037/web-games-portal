import type { IncomingMessage, ServerResponse } from 'node:http';

const attributes = 'Path=/; HttpOnly; Secure; SameSite=Lax';
export const sessionCookie = '__Host-session';
export const oauthStateCookie = '__Host-oauth-state';

export function readCookie(request: IncomingMessage, name: string): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export function setCookie(
  response: ServerResponse,
  name: string,
  value: string,
  maxAgeSeconds: number,
) {
  response.appendHeader('Set-Cookie', `${name}=${value}; Max-Age=${maxAgeSeconds}; ${attributes}`);
}

export function clearCookie(response: ServerResponse, name: string) {
  setCookie(response, name, '', 0);
}
