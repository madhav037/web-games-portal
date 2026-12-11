'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { whenLoadedAndIdle } from '../../lib/after-load';
import { consentChangeEvent, readConsent } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { ga4MeasurementId, startGa4 } from '../../lib/ga4';

export function Ga4Start() {
  const admin = isAdminPath(usePathname());

  useEffect(() => {
    const id = ga4MeasurementId;
    if (!id || admin) return;
    const startIfGranted = () => {
      if (readConsent(deviceStorage()).analytics === 'granted') {
        whenLoadedAndIdle(() => startGa4(id));
      }
    };
    startIfGranted();
    window.addEventListener(consentChangeEvent, startIfGranted);
    return () => window.removeEventListener(consentChangeEvent, startIfGranted);
  }, [admin]);

  return null;
}
