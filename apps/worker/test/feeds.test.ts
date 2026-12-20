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

  it('syncs only Playgama, nightly at 03:00 UTC, without GAMEPIX_SID', () => {
    expect(scheduleOf({})).toEqual([['Playgama', '0 3 * * *']]);
    expect(scheduleOf({ GAMEPIX_SID: '' })).toEqual([['Playgama', '0 3 * * *']]);
  });

  it('adds GamePix at 03:30 UTC, after Playgama, once GAMEPIX_SID is set', () => {
    expect(scheduleOf({ GAMEPIX_SID: 'test-sid' })).toEqual([
      ['Playgama', '0 3 * * *'],
      ['GamePix', '30 3 * * *'],
    ]);
  });

  it.each<Record<string, string>>([
    {},
    { GAMEDISTRIBUTION_FEED: '' },
    { GAMEDISTRIBUTION_FEED: 'off' },
  ])('leaves GameDistribution out with %j, even with SITE_URL set', (env) => {
    expect(scheduleOf({ ...env, SITE_URL: 'https://www.example.com' })).toEqual([
      ['Playgama', '0 3 * * *'],
    ]);
  });

  it('adds GameDistribution at 04:00 UTC, after Playgama and GamePix, once GAMEDISTRIBUTION_FEED is on', () => {
    expect(
      scheduleOf({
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
