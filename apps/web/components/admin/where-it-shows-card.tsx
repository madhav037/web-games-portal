'use client';

import type { AdminGameDetail } from '@wgp/api-contract/admin';
import { useId, useState } from 'react';
import { adminApi } from '../../lib/admin';
import { Card } from '../ui/card';
import { Switch } from '../ui/switch';
import { useAdminRefusal } from './admin-shell';
import { ErrorLine } from './admin-states';

export function WhereItShowsCard({
  game,
  onChange,
}: {
  game: AdminGameDetail;
  onChange: (game: AdminGameDetail) => void;
}) {
  const refused = useAdminRefusal();
  const labelId = useId();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<'saved' | 'failed'>();

  const toggleSameScreen = async () => {
    setBusy(true);
    setOutcome(undefined);
    const api = adminApi();
    try {
      onChange(
        await (game.sameScreenTwoPlayer
          ? api.unmarkSameScreen(game.slug)
          : api.markSameScreen(game.slug)),
      );
      setOutcome('saved');
    } catch (error) {
      if (!refused(error)) setOutcome('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="text-display-sm">Where it shows</h2>
      <div className="flex items-center justify-between gap-3 py-2.5">
        <div>
          <p className="font-extrabold" id={labelId}>
            Same-screen 2-player
          </p>
          <p className="text-sm font-semibold text-soft">
            Listed on /two-player and the home panel. Feed syncs keep your choice.
          </p>
        </div>
        <Switch
          checked={game.sameScreenTwoPlayer}
          aria-labelledby={labelId}
          disabled={busy}
          onClick={toggleSameScreen}
        />
      </div>
      {outcome === 'failed' ? <ErrorLine>Couldn’t save that, try again.</ErrorLine> : null}
      <p role="status" className="text-sm font-bold empty:hidden">
        {outcome === 'saved' ? 'Saved. Players see it within minutes.' : ''}
      </p>
    </Card>
  );
}
