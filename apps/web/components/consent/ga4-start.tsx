'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { whenLoadedAndIdle } from '../../lib/after-load';
import { consentChangeEvent, readConsent } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { ga4MeasurementId, sendGa4PageView, startGa4, stopGa4 } from '../../lib/ga4';

export function Ga4Start() {
  const path = usePathname();
  const admin = isAdminPath(path);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const id = ga4MeasurementId;
    if (!id || admin) return;
    let leftForAdmin = false;
    const granted = () => readConsent(deviceStorage()).analytics === 'granted';
    const followConsent = () => {
      if (granted()) {
        whenLoadedAndIdle(() => {
          if (leftForAdmin || !granted()) return;
          startGa4(id);
          setStarted(true);
        });
      } else {
        stopGa4(id);
      }
    };
    followConsent();
    window.addEventListener(consentChangeEvent, followConsent);
    return () => {
      leftForAdmin = true;
      window.removeEventListener(consentChangeEvent, followConsent);
    };
  }, [admin]);

  useEffect(() => {
    if (started && !admin) return sendGa4PageView(path);
  }, [started, admin, path]);

  return null;
}
