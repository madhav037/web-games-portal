import type { IncomingMessage, ServerResponse } from 'node:http';

const name = '__Host-session';
const attributes = 'Path=/; HttpOnly; Secure; SameSite=Lax';

export function readSessionCookie(request: IncomingMessage): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export function setSessionCookie(response: ServerResponse, token: string, maxAgeSeconds: number) {
  response.appendHeader('Set-Cookie', `${name}=${token}; Max-Age=${maxAgeSeconds}; ${attributes}`);
}

export function clearSessionCookie(response: ServerResponse) {
  response.appendHeader('Set-Cookie', `${name}=; Max-Age=0; ${attributes}`);
}
