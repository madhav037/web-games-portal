'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { whenLoadedAndIdle } from '../../lib/after-load';
import { consentChangeEvent, consentKey, readConsent, stopAsking } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { ga4MeasurementId, stopGa4 } from '../../lib/ga4';

type Ga4Tag = typeof import('../../lib/ga4-tag');

const loginLinkPath = '/sign-in/confirm';

export function Ga4Start() {
  const path = usePathname();
  const untracked = isAdminPath(path) || path === loginLinkPath;
  const [tag, setTag] = useState<Ga4Tag>();

  useEffect(() => {
    const id = ga4MeasurementId;
    if (!id || untracked) return;
    let left = false;
    const granted = () => readConsent(deviceStorage()).analytics === 'granted';
    const followConsent = () => {
      if (granted()) {
        whenLoadedAndIdle(() => {
          if (left || !granted()) return;
          import('../../lib/ga4-tag')
            .then((loaded) => {
              if (left || !granted()) return;
              loaded.startGa4(id);
              setTag(loaded);
            })
            .catch((error: unknown) => console.warn('Google Analytics did not load', error));
        });
      } else {
        stopGa4(id);
      }
    };
    const followOtherTab = (event: StorageEvent) => {
      if (event.key !== consentKey && event.key !== null) return;
      if (readConsent(deviceStorage()).analytics !== 'unset') stopAsking();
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
  }, [untracked]);

  useEffect(() => {
    if (tag && !untracked) return tag.sendGa4PageView(path);
  }, [tag, untracked, path]);

  return null;
}
