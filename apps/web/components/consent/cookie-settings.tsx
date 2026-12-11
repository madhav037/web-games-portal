'use client';

import { useOnDemand } from '../../lib/use-on-demand';

export function CookieSettingsButton({ className }: { className: string }) {
  const sheet = useOnDemand(
    () => import('./cookie-settings-sheet').then(({ CookieSettingsSheet }) => CookieSettingsSheet),
    'cookie settings sheet',
  );
  return (
    <>
      <button type="button" className={className} onClick={sheet.open}>
        Cookie settings
      </button>
      {sheet.Loaded && <sheet.Loaded onClose={sheet.close} />}
    </>
  );
}
