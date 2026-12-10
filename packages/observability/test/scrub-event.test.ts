import type { Event } from '@sentry/node';
import { describe, expect, it } from 'vitest';
import { scrubEvent } from '../src/scrub-event.js';

const stacktrace = {
  frames: [
    {
      filename: 'https://play.example/_next/static/chunks/page.js?token=frame-secret',
      abs_path: 'https://play.example/_next/static/chunks/page.js?token=frame-secret',
      function: 'GamePage.render',
      lineno: 12,
      colno: 4,
      in_app: true,
    },
  ],
};

function nastyEvent(): Event {
  return {
    event_id: 'abc123',
    release: 'sha-1234',
    transaction: 'GET /v1/games/:slug',
    message: 'sign-in failed for player@example.com',
    logentry: { message: 'mail to second.player@example.org bounced' },
    user: { id: 'user-42', email: 'player@example.com', ip_address: '203.0.113.7' },
    request: {
      url: 'https://api.example/v1/games/tile-valley?token=link-secret&email=player%40example.com',
      method: 'GET',
      data: { password: 'hunter2' },
      query_string: 'token=link-secret&email=player%40example.com',
      cookies: { session: 'session-secret' },
      headers: {
        Authorization: 'Bearer auth-secret',
        cookie: 'session=session-secret',
        'X-Forwarded-For': '203.0.113.7',
        'x-real-ip': '203.0.113.7',
        'cf-connecting-ip': '203.0.113.7',
        'true-client-ip': '203.0.113.7',
        referer: 'https://play.example/sign-in?token=referer-secret',
        accept: 'application/json',
        'x-invitee': 'friend@example.net',
      },
    },
    exception: {
      values: [
        {
          type: 'Error',
          value: 'no account for player@example.com',
          stacktrace,
        },
      ],
    },
    breadcrumbs: [
      { type: 'default', category: 'auth', message: 'link sent to player@example.com' },
      {
        type: 'http',
        category: 'http',
        data: {
          url: 'https://api.example/v1/invites/pal@example.com?token=crumb-secret',
          method: 'GET',
          'http.query': 'token=crumb-secret',
          'http.fragment': 'frag-secret',
          status_code: 200,
        },
      },
      {
        category: 'console',
        level: 'log',
        message: 'debug player@example.com',
        data: { arguments: ['debug', 'player@example.com', { cookie: 'session-secret' }] },
      },
    ],
    tags: { requestId: 'req-7', route: '/v1/games/:slug', invitee: 'friend@example.net' },
  };
}

describe('scrubEvent', () => {
  it('removes every piece of personal data from a nasty event', () => {
    const scrubbed = JSON.stringify(scrubEvent(nastyEvent()));

    for (const secret of [
      'user-42',
      '@example',
      '%40example',
      '203.0.113.7',
      'session-secret',
      'auth-secret',
      'hunter2',
      'link-secret',
      'crumb-secret',
      'frag-secret',
      'frame-secret',
      'referer-secret',
      'token=',
    ]) {
      expect(scrubbed).not.toContain(secret);
    }
  });

  it('keeps the stack trace, route, release and requestId tag', () => {
    const scrubbed = scrubEvent(nastyEvent());

    expect(scrubbed).toMatchObject({
      release: 'sha-1234',
      transaction: 'GET /v1/games/:slug',
      tags: { requestId: 'req-7', route: '/v1/games/:slug', invitee: '[email]' },
      message: 'sign-in failed for [email]',
      request: {
        url: 'https://api.example/v1/games/tile-valley',
        method: 'GET',
        headers: {
          accept: 'application/json',
          referer: 'https://play.example/sign-in',
          'x-invitee': '[email]',
        },
      },
    });
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.exception?.values?.[0]).toMatchObject({
      type: 'Error',
      value: 'no account for [email]',
      stacktrace: {
        frames: [
          {
            filename: 'https://play.example/_next/static/chunks/page.js',
            function: 'GamePage.render',
            lineno: 12,
            colno: 4,
            in_app: true,
          },
        ],
      },
    });
    expect(scrubbed.breadcrumbs).toEqual([
      { type: 'default', category: 'auth', message: 'link sent to [email]' },
      {
        type: 'http',
        category: 'http',
        data: { url: 'https://api.example/v1/invites/[email]', method: 'GET', status_code: 200 },
      },
      { category: 'console', level: 'log', message: 'debug [email]' },
    ]);
  });

  it('leaves the event it was given untouched', () => {
    const event = nastyEvent();

    scrubEvent(event);

    expect(event).toEqual(nastyEvent());
  });
});
