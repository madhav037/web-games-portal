import { Injectable, Logger } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Authenticator } from 'passport';
import { type Profile, Strategy, type StrategyOptions } from 'passport-google-oauth20';
import { clientIp } from '../../common/client-ip.js';
import { Clock } from '../../common/clock.js';
import { Env } from '../../common/env.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { UsersService } from '../users/users.service.js';
import { oauthStateCookie, readCookie, setCookie } from './host-cookie.js';
import { newSecretToken, sha256 } from './secret-token.js';
import { SessionsService } from './sessions.service.js';

const stateSeconds = 10 * 60;
const callbackLimit = { name: 'google-callback', max: 20, windowSeconds: 15 * 60 };
const adultMark = 'adult';

export type GoogleRefusal =
  'refused' | 'rate-limited' | 'age-required' | 'email-unverified' | 'unavailable';

export type GoogleSignInResult = { token: string } | { refused: GoogleRefusal };

export type OAuthRequest = IncomingMessage & {
  query: Record<string, unknown>;
  res?: ServerResponse;
};

type StateDone = (error: Error | null, ok: boolean, state?: { adult: boolean }) => void;

class CookieStateStore {
  store(request: OAuthRequest, _meta: unknown, done: (error: Error | null, state: string) => void) {
    const state = newSecretToken();
    const age = request.query.ageConfirmed === 'true' ? adultMark : 'unknown';
    if (request.res) setCookie(request.res, oauthStateCookie, `${state}.${age}`, stateSeconds);
    done(null, state);
  }

  verify(request: OAuthRequest, provided: unknown, done: StateDone) {
    const [state, age] = readCookie(request, oauthStateCookie)?.split('.') ?? [];
    if (!state || typeof provided !== 'string' || sha256(state) !== sha256(provided)) {
      return done(null, false);
    }
    done(null, true, { adult: age === adultMark });
  }
}

type GoogleStateStore = NonNullable<StrategyOptions['store']>;

function googlePassport(env: Env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
  const passport = new Authenticator();
  passport.use(
    new Strategy(
      {
        clientID: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        callbackURL: new URL('/v1/auth/google/callback', env.WEB_ORIGIN).href,
        authorizationURL: env.GOOGLE_AUTHORIZATION_URL,
        tokenURL: env.GOOGLE_TOKEN_URL,
        userProfileURL: env.GOOGLE_USERINFO_URL,
        scope: ['openid', 'email'],
        store: new CookieStateStore() as unknown as GoogleStateStore,
      },
      (_accessToken, _refreshToken, profile, done) => done(null, profile),
    ),
  );
  return passport;
}

type GooglePassport = NonNullable<ReturnType<typeof googlePassport>>;

interface Verified {
  profile: Profile;
  adult: boolean;
}

@Injectable()
export class GoogleSignInService {
  private readonly logger = new Logger('GoogleSignIn');
  private readonly passport: GooglePassport | null;

  constructor(
    private readonly rateLimiter: RateLimiter,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly clock: Clock,
    env: Env,
  ) {
    this.passport = googlePassport(env);
  }

  get available(): boolean {
    return this.passport !== null;
  }

  start(request: OAuthRequest, response: ServerResponse): Promise<void> {
    return new Promise((resolve, reject) => {
      response.once('finish', resolve);
      this.passport?.authenticate('google', { session: false }, reject)(request, response, reject);
    });
  }

  async finish(request: OAuthRequest, response: ServerResponse): Promise<GoogleSignInResult> {
    if (!this.passport) return { refused: 'unavailable' };
    try {
      await this.rateLimiter.hit(callbackLimit, clientIp(request));
    } catch {
      return { refused: 'rate-limited' };
    }
    const verified = await this.verify(this.passport, request, response);
    if (!verified) return { refused: 'refused' };
    const { profile, adult } = verified;
    const [email] = profile.emails ?? [];
    const signIn = await this.users.signInWithGoogle(
      { subject: profile.id, email: email?.value, emailVerified: email?.verified === true },
      adult ? this.clock.now() : null,
    );
    if ('refused' in signIn) return signIn;
    return { token: await this.sessions.start(signIn.userId) };
  }

  private verify(
    passport: GooglePassport,
    request: OAuthRequest,
    response: ServerResponse,
  ): Promise<Verified | null> {
    if (typeof request.query.code !== 'string') return Promise.resolve(null);
    return new Promise((resolve) => {
      const settle = (error: unknown, profile?: Profile | false, info?: { state?: unknown }) => {
        if (error) this.logger.warn(`Google sign-in failed: ${errorName(error)}`);
        resolve(profile ? { profile, adult: isAdultState(info?.state) } : null);
      };
      passport.authenticate('google', { session: false }, settle)(request, response, settle);
    });
  }
}

const isAdultState = (state: unknown) =>
  typeof state === 'object' && state !== null && 'adult' in state && state.adult === true;

const errorName = (error: unknown) => (error instanceof Error ? error.name : 'unknown error');
