import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const adsenseScriptUrl = /^https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/;
const googleAdHost =
  /(^|\.)(googlesyndication\.com|doubleclick\.net|googleadservices\.com|adtrafficquality\.google|adservice\.google\.[a-z.]+|fundingchoicesmessages\.google\.com)$/;

const fakeAdsense = readFileSync(
  new URL('../../../infra/ci/fake-adsense.js', import.meta.url),
  'utf8',
);

export type AdsenseTraffic = { scriptLoads: string[]; blockedAdRequests: string[] };

export async function fakeAdsenseScript(page: Page): Promise<AdsenseTraffic> {
  const traffic: AdsenseTraffic = { scriptLoads: [], blockedAdRequests: [] };
  await page.route(
    (url) => googleAdHost.test(url.hostname),
    (route) => {
      const url = route.request().url();
      if (adsenseScriptUrl.test(url)) {
        traffic.scriptLoads.push(url);
        return route.fulfill({ contentType: 'text/javascript', body: fakeAdsense });
      }
      traffic.blockedAdRequests.push(url);
      return route.abort();
    },
  );
  return traffic;
}
