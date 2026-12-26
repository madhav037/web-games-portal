import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { configuredFeeds, feedPriority } from '../src/feed-sync/feeds.js';

describe('configured Feeds', () => {
  const required = {
    DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
    REDIS_URL: 'redis://localhost:6379',
  };

  const scheduleOf = (env: Record<string, string>) =>
    configuredFeeds(loadEnv({ ...required, ...env })).map(({ name, cron }) => [name, cron]);

  it.each<Record<string, string>>([{}, { PLAYGAMA_FEED: '' }, { PLAYGAMA_FEED: 'off' }])(
    'leaves Playgama out with %j, even with its other settings set',
    (env) => {
      expect(scheduleOf(env)).toEqual([]);
      expect(
        scheduleOf({
          ...env,
          PLAYGAMA_CLID: 'test-clid',
          PLAYGAMA_EXPORT_URL: 'http://127.0.0.1:3002/',
        }),
      ).toEqual([]);
    },
  );

  it('syncs only Playgama, nightly at 03:00 UTC, once PLAYGAMA_FEED is on, without GAMEPIX_SID', () => {
    expect(scheduleOf({ PLAYGAMA_FEED: 'on' })).toEqual([['Playgama', '0 3 * * *']]);
    expect(scheduleOf({ PLAYGAMA_FEED: 'on', GAMEPIX_SID: '' })).toEqual([
      ['Playgama', '0 3 * * *'],
    ]);
  });

  it('syncs GamePix alone while Playgama is off', () => {
    expect(scheduleOf({ GAMEPIX_SID: 'test-sid' })).toEqual([['GamePix', '30 3 * * *']]);
  });

  it('adds GamePix at 03:30 UTC, after Playgama, once GAMEPIX_SID is set', () => {
    expect(scheduleOf({ PLAYGAMA_FEED: 'on', GAMEPIX_SID: 'test-sid' })).toEqual([
      ['Playgama', '0 3 * * *'],
      ['GamePix', '30 3 * * *'],
    ]);
  });

  it.each<Record<string, string>>([
    {},
    { GAMEDISTRIBUTION_FEED: '' },
    { GAMEDISTRIBUTION_FEED: 'off' },
  ])('leaves GameDistribution out with %j, even with SITE_URL set', (env) => {
    expect(
      scheduleOf({ PLAYGAMA_FEED: 'on', ...env, SITE_URL: 'https://www.example.com' }),
    ).toEqual([['Playgama', '0 3 * * *']]);
  });

  it('adds GameDistribution at 04:00 UTC, after Playgama and GamePix, once GAMEDISTRIBUTION_FEED is on', () => {
    expect(
      scheduleOf({
        PLAYGAMA_FEED: 'on',
        GAMEPIX_SID: 'test-sid',
        GAMEDISTRIBUTION_FEED: 'on',
        SITE_URL: 'https://www.example.com',
      }),
    ).toEqual([
      ['Playgama', '0 3 * * *'],
      ['GamePix', '30 3 * * *'],
      ['GameDistribution', '0 4 * * *'],
    ]);
  });

  it('gives GameDistribution the lowest duplicate priority', () => {
    expect(feedPriority).toEqual(['Playgama', 'GamePix', 'GameDistribution']);
  });
});
