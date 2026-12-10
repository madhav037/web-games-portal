import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppError } from '../../common/errors.js';
import { readCookie, sessionCookie, setCookie } from './host-cookie.js';
import {
  type ActiveSession,
  type SessionsService,
  sessionLifetimeSeconds,
} from './sessions.service.js';

export async function signedInAccountOrGuest(
  sessions: SessionsService,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<ActiveSession | null> {
  const token = readCookie(request, sessionCookie);
  const session = token ? await sessions.resolve(token) : null;
  if (token && session?.extended) {
    setCookie(response, sessionCookie, token, sessionLifetimeSeconds);
  }
  return session;
}

export async function signedInAccount(
  sessions: SessionsService,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<ActiveSession> {
  const session = await signedInAccountOrGuest(sessions, request, response);
  if (!session) throw new AppError('NOT_SIGNED_IN', 'Not signed in');
  return session;
}
