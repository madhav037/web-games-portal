'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { adsenseClient } from '../../lib/ads';
import { consentChangeEvent, consentKey, readConsent, stopAsking } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { adsMarker } from './ads-marker';

export { adsMarker };

type AdsWindow = Window & { adsbygoogle?: object[] };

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
    const granted = () => readConsent(deviceStorage()).ads === 'granted';
    const followConsent = () => {
      if (!granted()) return;
      addAdsenseOnce(client);
      pushVisibleSlots();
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
      window.removeEventListener(consentChangeEvent, followConsent);
      window.removeEventListener('storage', followOtherTab);
    };
  }, [admin]);

  return null;
}
