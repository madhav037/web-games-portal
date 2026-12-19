'use client';

import type { ReactNode } from 'react';
import { type AnalyticsChoice, stopAsking, writeConsent } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';

export const chooseAnalytics = (analytics: AnalyticsChoice) => {
  writeConsent(deviceStorage(), analytics);
  stopAsking();
};

export function ConsentChoiceButton({
  analytics,
  children,
}: {
  analytics: AnalyticsChoice;
  children: ReactNode;
}) {
  return (
    <Button variant="outline" size="sm" onClick={() => chooseAnalytics(analytics)}>
      {children}
    </Button>
  );
}
