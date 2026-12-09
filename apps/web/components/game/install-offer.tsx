import { useEffect, useState } from 'react';
import { type InstallOfferKind, installPrompt, markInstallOffered } from '../../lib/install-offer';
import { deviceStorage } from '../../lib/recent-games';
import { siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export function InstallOffer({ kind }: { kind: InstallOfferKind }) {
  const [open, setOpen] = useState(true);

  useEffect(() => markInstallOffered(deviceStorage()), []);

  if (!open) return null;

  const install = () => {
    installPrompt()
      ?.prompt()
      .catch((error: unknown) => console.warn('The install prompt did not open', error));
    setOpen(false);
  };

  return (
    <section
      aria-labelledby="install-offer-title"
      className="mt-3.5 flex gap-3 rounded-lg border-line border-ink bg-panel p-3.5 md:mt-4 md:gap-4 md:p-4"
    >
      <Icon name="phone" size={24} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <h3 id="install-offer-title" className="font-display text-display-sm">
          Play from your home screen
        </h3>
        <p className="mt-1 text-sm font-bold text-soft">
          {kind === 'hint'
            ? 'Tap Share, then Add to Home Screen.'
            : `${siteName} opens like an app, one tap from your next game.`}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {kind === 'prompt' ? (
            <Button variant="ink" onClick={install}>
              Install
            </Button>
          ) : null}
          <Button variant="text" onClick={() => setOpen(false)}>
            {kind === 'hint' ? 'Got it' : 'Not now'}
          </Button>
        </div>
      </div>
    </section>
  );
}
