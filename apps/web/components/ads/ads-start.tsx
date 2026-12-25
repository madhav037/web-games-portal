'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { adsenseClient } from '../../lib/ads';
import { type AdsRegion, adsRegionKey, adsRegionPath } from '../../lib/ads-region';
import {
  adsAllowed,
  consentChangeEvent,
  consentKey,
  dropAdsDefault,
  readConsent,
  stopAsking,
} from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { adsMarker } from './ads-marker';

export { adsMarker };

type AdsWindow = Window & {
  adsbygoogle?: object[] & { requestNonPersonalizedAds?: 0 | 1 };
};

let regionAnswer: Promise<AdsRegion> | undefined;

async function askRegion(): Promise<AdsRegion> {
  try {
    const response = await fetch(adsRegionPath, { cache: 'no-store' });
    if (!response.ok) throw new Error(`The ads region answered ${response.status}`);
    const { region } = (await response.json()) as { region: unknown };
    const known: AdsRegion = region === 'default' ? 'default' : 'ask';
    deviceStorage()?.setItem(adsRegionKey, known);
    return known;
  } catch (error) {
    console.warn('The ads region is unknown, so ads wait for a yes', error);
    return 'ask';
  }
}

const pushedSlots = new WeakSet<Element>();

function addAdsenseOnce(client: string): void {
  if (document.querySelector('script[data-wgp-ads]')) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  script.dataset.wgpAds = adsMarker;
  document.head.append(script);
}

function pushVisibleSlots(): void {
  const queue = ((window as AdsWindow).adsbygoogle ??= []);
  queue.requestNonPersonalizedAds = 1;
  for (const slot of document.querySelectorAll<HTMLElement>('ins.adsbygoogle')) {
    if (pushedSlots.has(slot) || slot.offsetWidth === 0) continue;
    pushedSlots.add(slot);
    queue.push({});
  }
}

export function AdsStart() {
  const admin = isAdminPath(usePathname());

  useEffect(() => {
    const client = adsenseClient;
    if (!client || admin) return;
    let left = false;
    const choice = () => readConsent(deviceStorage()).ads;
    const start = () => {
      addAdsenseOnce(client);
      pushVisibleSlots();
    };
    const startWhereOnByDefault = async () => {
      const region = await (regionAnswer ??= askRegion());
      if (region === 'ask') dropAdsDefault();
      if (!left && adsAllowed(choice())) start();
    };
    const followConsent = () => {
      if (choice() === 'granted') start();
      else if (choice() === 'unset') void startWhereOnByDefault();
    };
    const followOtherTab = (event: StorageEvent) => {
      if (event.key !== consentKey && event.key !== null) return;
      if (readConsent(deviceStorage()).ads !== 'unset') stopAsking();
      followConsent();
    };
    followConsent();
    window.addEventListener(consentChangeEvent, followConsent);
    window.addEventListener('storage', followOtherTab);
    return () => {
      left = true;
      window.removeEventListener(consentChangeEvent, followConsent);
      window.removeEventListener('storage', followOtherTab);
    };
  }, [admin]);

  return null;
}
