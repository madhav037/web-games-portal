'use client';

import type { AdminGameDetail } from '@wgp/api-contract/admin';
import { ApiError } from '@wgp/api-contract';
import { useEffect, useId, useState } from 'react';
import { adminApi } from '../../lib/admin';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { closeSheet, Sheet } from '../ui/sheet';
import { useAdminRefusal } from './admin-shell';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';
import { StatusPill } from './status-pill';
import { WhereItShowsCard } from './where-it-shows-card';

type Loaded = AdminGameDetail | 'loading' | 'failed' | 'missing';

export function AdminGamePage({ slug }: { slug: string }) {
  const refused = useAdminRefusal();
  const [game, setGame] = useState<Loaded>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setGame('loading');
    adminApi(controller.signal)
      .getAdminGame(slug)
      .then(setGame)
      .catch((error: unknown) => {
        if (controller.signal.aborted || refused(error)) return;
        setGame(
          error instanceof ApiError && error.code === 'GAME_NOT_FOUND' ? 'missing' : 'failed',
        );
      });
    return () => controller.abort();
  }, [slug, attempt, refused]);

  if (game === 'loading') return <AdminSkeleton />;
  if (game === 'failed') return <Retry onRetry={() => setAttempt(attempt + 1)} />;
  if (game === 'missing') {
    return (
      <Card>
        <h1 className="text-display-md">No Game has that address</h1>
        <div>
          <Button variant="outline" size="sm" href="/admin/games">
            Back to Games
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <main className="mx-auto grid max-w-200 gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <img
          src={game.thumbnailUrl}
          alt=""
          width={120}
          height={75}
          className="aspect-16/10 w-30 rounded-sm bg-skeleton object-cover"
        />
        <div className="min-w-0">
          <h1 className="text-display-lg">{game.title}</h1>
          <p className="text-sm text-soft">
            {game.slug} · from {game.feedName} ·{' '}
            <a href={game.publicUrl} className="font-bold text-ink underline">
              Open its public page
            </a>
          </p>
        </div>
      </div>
      <StatusCard game={game} onChange={setGame} />
      <WhereItShowsCard game={game} onChange={setGame} />
    </main>
  );
}

const lockedBecause: Partial<Record<string, string>> = {
  brand: 'The Feed sync’s brand filter hides it. Change the filter file’s allowlist to show it.',
  notFamilySafe:
    'The Feed sync’s Family-safe filter hides it. Change the filter file’s allowlist to show it.',
  unsupportedHost: 'Its Feed host is not supported, so the Feed sync hides it.',
  removedFromFeed: 'Its Feed no longer lists it, so the Feed sync hides it.',
};

function StatusCard({
  game,
  onChange,
}: {
  game: AdminGameDetail;
  onChange: (game: AdminGameDetail) => void;
}) {
  const refused = useAdminRefusal();
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const act = async (change: () => Promise<AdminGameDetail>) => {
    setBusy(true);
    setFailure(undefined);
    try {
      onChange(await change());
    } catch (error) {
      if (!refused(error)) {
        setFailure(
          error instanceof ApiError && error.code === 'GAME_STATUS_LOCKED'
            ? 'This Game can’t be shown again from here.'
            : 'Couldn’t save that, try again.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const manual = game.status === 'hidden' && game.hiddenReason === 'manual';
  const locked = game.status === 'hidden' && !manual;
  return (
    <Card>
      <h2 className="text-display-sm">Status</h2>
      <StatusPill status={game.status} hiddenReason={game.hiddenReason} />
      {game.status === 'broken' ? (
        <p className="text-sm text-soft">
          The health check decides when a broken Game comes back. Hiding it keeps it off the site
          whatever the check finds.
        </p>
      ) : null}
      {locked ? (
        <p className="rounded-md border-2 border-dashed border-soft p-3 text-sm font-bold">
          {lockedBecause[game.hiddenReason ?? ''] ?? 'The Feed sync hides it.'}
        </p>
      ) : null}
      {failure ? <ErrorLine>{failure}</ErrorLine> : null}
      <div>
        {manual ? (
          <Button
            variant="ink"
            size="sm"
            disabled={busy}
            onClick={() => act(() => adminApi().showGame(game.slug))}
          >
            Show again
          </Button>
        ) : locked ? null : (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
            Hide…
          </Button>
        )}
      </div>
      {confirming ? (
        <Sheet titleId={titleId} title={`Hide ${game.title}?`} onClose={() => setConfirming(false)}>
          <p className="mt-2 text-soft">
            It leaves every list, search and Game page within minutes
            {game.featured ? ', and leaves the featured row' : ''}. You can show it again here.
          </p>
          <div className="mt-5 grid gap-2.5 md:grid-cols-2">
            <Button variant="outline" onClick={closeSheet}>
              Keep it on the site
            </Button>
            <Button
              variant="ink"
              onClick={(event) => {
                closeSheet(event);
                void act(() => adminApi().hideGame(game.slug));
              }}
            >
              {`Hide ${game.title}`}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </Card>
  );
}
