'use client';

import { type ComponentType, useEffect, useState } from 'react';
import { whenLoadedAndIdle } from '../../lib/after-load';
import { adsenseClient } from '../../lib/adsense-client';

export function LazyAdsStart() {
  const [AdsStart, setAdsStart] = useState<ComponentType>();

  useEffect(() => {
    if (!adsenseClient) return;
    let left = false;
    whenLoadedAndIdle(() => {
      import('./ads-start')
        .then((loaded) => {
          if (!left) setAdsStart(() => loaded.AdsStart);
        })
        .catch((error: unknown) => console.warn('The ad loader did not load', error));
    });
    return () => {
      left = true;
    };
  }, []);

  return AdsStart ? <AdsStart /> : null;
}
