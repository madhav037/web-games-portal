import type { Env } from '../common/env.js';
import type { CatalogSource, FeedAdapter } from './feed-adapter.js';
import {
  GAMEPIX,
  GAMEPIX_FEED_URL,
  gamepixAdapter,
  gamepixCatalogSource,
} from './gamepix-source.js';
import { PLAYGAMA, playgamaAdapter, playgamaCatalogSource } from './playgama-source.js';

// shortcut: Playgama wins duplicates until GamePix's revenue share is known, reorder once it is
export const feedPriority = [PLAYGAMA, GAMEPIX];

export interface ConfiguredFeed {
  name: string;
  cron: string;
  adapter: FeedAdapter;
}

export function configuredFeeds(
  env: Env,
  downloads: Partial<Record<string, CatalogSource>> = {},
): ConfiguredFeed[] {
  const feeds: ConfiguredFeed[] = [
    {
      name: PLAYGAMA,
      cron: '0 3 * * *',
      adapter: playgamaAdapter(
        downloads[PLAYGAMA] ?? playgamaCatalogSource(env.PLAYGAMA_EXPORT_URL),
        env.PLAYGAMA_CLID,
      ),
    },
  ];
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
  return feeds;
}

export function feedsOff(env: Env): { name: string; reason: string }[] {
  return env.GAMEPIX_SID
    ? []
    : [{ name: GAMEPIX, reason: 'The GamePix Feed is off because GAMEPIX_SID is not set' }];
}
