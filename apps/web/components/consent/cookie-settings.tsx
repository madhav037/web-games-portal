'use client';

import { stopAsking, writeConsent } from '../../lib/consent';
import { deviceStorage } from '../../lib/device-list';
import { useOnDemand } from '../../lib/use-on-demand';

export function CookieSettingsButton({
  className,
  optOutOfAds = false,
}: {
  className: string;
  optOutOfAds?: boolean;
}) {
  const sheet = useOnDemand(
    () => import('./cookie-settings-sheet').then(({ CookieSettingsSheet }) => CookieSettingsSheet),
    'cookie settings sheet',
  );
  const open = () => {
    if (optOutOfAds) {
      writeConsent(deviceStorage(), { ads: 'denied' });
      stopAsking();
    }
    sheet.open();
  };
  return (
    <>
      <button type="button" className={className} onClick={open}>
        {optOutOfAds ? 'Do Not Sell or Share My Personal Information' : 'Cookie settings'}
      </button>
      {sheet.Loaded && <sheet.Loaded onClose={sheet.close} />}
    </>
  );
}
