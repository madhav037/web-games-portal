import type { Env } from '../common/env.js';
import type { CatalogSource, FeedAdapter } from './feed-adapter.js';
import {
  GAMEDISTRIBUTION,
  GAMEDISTRIBUTION_FEED_URL,
  gamedistributionAdapter,
  gamedistributionCatalogSource,
} from './gamedistribution-source.js';
import {
  GAMEPIX,
  GAMEPIX_FEED_URL,
  gamepixAdapter,
  gamepixCatalogSource,
} from './gamepix-source.js';
import { PLAYGAMA, playgamaAdapter, playgamaCatalogSource } from './playgama-source.js';

// shortcut: Playgama wins duplicates until GamePix's revenue share is known and GameDistribution's 33% is the lowest known, reorder once the shares are known
export const feedPriority = [PLAYGAMA, GAMEPIX, GAMEDISTRIBUTION];

export interface ConfiguredFeed {
  name: string;
  cron: string;
  adapter: FeedAdapter;
}

export function configuredFeeds(
  env: Env,
  downloads: Partial<Record<string, CatalogSource>> = {},
): ConfiguredFeed[] {
  const feeds: ConfiguredFeed[] = [];
  if (playgamaOn(env)) {
    feeds.push({
      name: PLAYGAMA,
      cron: '0 3 * * *',
      adapter: playgamaAdapter(
        downloads[PLAYGAMA] ?? playgamaCatalogSource(env.PLAYGAMA_EXPORT_URL),
        env.PLAYGAMA_CLID,
      ),
    });
  }
  if (env.GAMEPIX_SID) {
    feeds.push({
      name: GAMEPIX,
      cron: '30 3 * * *',
      adapter: gamepixAdapter(
        downloads[GAMEPIX] ??
          gamepixCatalogSource(env.GAMEPIX_FEED_URL || GAMEPIX_FEED_URL, env.GAMEPIX_SID),
        env.GAMEPIX_SID,
      ),
    });
  }
  const gamedistributionSiteUrl = gamedistributionOn(env) ? env.SITE_URL : undefined;
  if (gamedistributionSiteUrl) {
    feeds.push({
      name: GAMEDISTRIBUTION,
      cron: '0 4 * * *',
      adapter: gamedistributionAdapter(
        downloads[GAMEDISTRIBUTION] ??
          gamedistributionCatalogSource(env.GAMEDISTRIBUTION_FEED_URL || GAMEDISTRIBUTION_FEED_URL),
        gamedistributionSiteUrl,
      ),
    });
  }
  return feeds;
}

const playgamaOn = (env: Env) => env.PLAYGAMA_FEED === 'on';

const gamedistributionOn = (env: Env) => env.GAMEDISTRIBUTION_FEED === 'on';

export function feedsOff(env: Env): { name: string; reason: string }[] {
  return [
    ...(playgamaOn(env)
      ? []
      : [{ name: PLAYGAMA, reason: 'The Playgama Feed is off because PLAYGAMA_FEED is not on' }]),
    ...(env.GAMEPIX_SID
      ? []
      : [{ name: GAMEPIX, reason: 'The GamePix Feed is off because GAMEPIX_SID is not set' }]),
    ...(gamedistributionOn(env)
      ? []
      : [
          {
            name: GAMEDISTRIBUTION,
            reason: 'The GameDistribution Feed is off because GAMEDISTRIBUTION_FEED is not on',
          },
        ]),
  ];
}
