'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { whenLoadedAndIdle } from '../../lib/after-load';
import { consentChangeEvent, readConsent } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { ga4MeasurementId, startGa4, stopGa4 } from '../../lib/ga4';

export function Ga4Start() {
  const admin = isAdminPath(usePathname());

  useEffect(() => {
    const id = ga4MeasurementId;
    if (!id || admin) return;
    const granted = () => readConsent(deviceStorage()).analytics === 'granted';
    const followConsent = () => {
      if (granted()) {
        whenLoadedAndIdle(() => {
          if (granted()) startGa4(id);
        });
      } else {
        stopGa4(id);
      }
    };
    followConsent();
    window.addEventListener(consentChangeEvent, followConsent);
    return () => window.removeEventListener(consentChangeEvent, followConsent);
  }, [admin]);

  return null;
}
