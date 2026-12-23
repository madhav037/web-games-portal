'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { whenLoadedAndIdle } from '../../lib/after-load';
import { consentChangeEvent, consentKey, readConsent, stopAsking } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { ga4MeasurementId, stopGa4 } from '../../lib/ga4';

type Ga4Tag = typeof import('../../lib/ga4-tag');

export function Ga4Start() {
  const path = usePathname();
  const admin = isAdminPath(path);
  const [tag, setTag] = useState<Ga4Tag>();

  useEffect(() => {
    const id = ga4MeasurementId;
    if (!id || admin) return;
    let leftForAdmin = false;
    const granted = () => readConsent(deviceStorage()).analytics === 'granted';
    const followConsent = () => {
      if (granted()) {
        whenLoadedAndIdle(() => {
          if (leftForAdmin || !granted()) return;
          import('../../lib/ga4-tag')
            .then((loaded) => {
              if (leftForAdmin || !granted()) return;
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
      leftForAdmin = true;
      window.removeEventListener(consentChangeEvent, followConsent);
      window.removeEventListener('storage', followOtherTab);
    };
  }, [admin]);

  useEffect(() => {
    if (tag && !admin) return tag.sendGa4PageView(path);
  }, [tag, admin, path]);

  return null;
}
