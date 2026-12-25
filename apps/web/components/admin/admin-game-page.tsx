'use client';

import type { AdminGameDetail } from '@wgp/api-contract/admin';
import { ApiError } from '@wgp/api-contract/api-error';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { adminApi, hiddenBecause } from '../../lib/admin';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { closeSheet, Sheet } from '../ui/sheet';
import { Switch } from '../ui/switch';
import { useAdminRefusal } from './admin-shell';
import { AdminSkeleton, ErrorLine, Retry } from './admin-states';
import { GameTextCard } from './game-text-card';
import { StatusPill, SwipeFeedPill, SwipeFeedReasons } from './status-pill';
import { gameArt } from '../../lib/thumbnails';

type Loaded = AdminGameDetail | 'loading' | 'failed' | 'missing';
export type SaveGame = (change: () => Promise<AdminGameDetail>) => Promise<AdminGameDetail>;

export function AdminGamePage({ slug }: { slug: string }) {
  const refused = useAdminRefusal();
  const [game, setGame] = useState<Loaded>('loading');
  const [attempt, setAttempt] = useState(0);
  const asked = useRef(0);
  const shown = useRef(0);

  const ask = useCallback(async (load: () => Promise<AdminGameDetail>) => {
    const mine = ++asked.current;
    const answer = await load();
    if (mine > shown.current) {
      shown.current = mine;
      setGame(answer);
    }
    return answer;
  }, []);

  const save = useCallback<SaveGame>(
    async (change) => {
      try {
        return await ask(change);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          await ask(() => adminApi().getAdminGame(slug)).catch(() => undefined);
        }
        throw error;
      }
    },
    [ask, slug],
  );

  useEffect(() => {
    const controller = new AbortController();
    setGame('loading');
    ask(() => adminApi(controller.signal).getAdminGame(slug)).catch((error: unknown) => {
      if (controller.signal.aborted || refused(error)) return;
      setGame(error instanceof ApiError && error.code === 'GAME_NOT_FOUND' ? 'missing' : 'failed');
    });
    return () => controller.abort();
  }, [slug, attempt, refused, ask]);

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
    <main className="mx-auto grid max-w-200 grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <img
          {...gameArt(game)}
          sizes="120px"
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
      <StatusCard game={game} save={save} />
      <WhereItShowsCard game={game} save={save} />
      <GameTextCard game={game} save={save} />
    </main>
  );
}

function useGameChange(save: SaveGame, refusals: Partial<Record<string, string>>) {
  const refused = useAdminRefusal();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<string>();

  const act = async (change: () => Promise<AdminGameDetail>) => {
    setBusy(true);
    setSaved(false);
    setFailure(undefined);
    try {
      await save(change);
      setSaved(true);
    } catch (error) {
      if (!refused(error)) {
        setFailure(
          (error instanceof ApiError && refusals[error.code]) || 'Couldn’t save that, try again.',
        );
      }
    } finally {
      setBusy(false);
    }
  };
  return { busy, saved, failure, act };
}

function StatusCard({ game, save }: { game: AdminGameDetail; save: SaveGame }) {
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);
  const { busy, saved, failure, act } = useGameChange(save, {
    GAME_STATUS_LOCKED: 'This Game can’t be shown again from here.',
  });

  const reason = game.status === 'hidden' ? game.hiddenReason : null;
  const manual = reason === 'manual';
  const locked = game.status === 'hidden' && !manual;
  return (
    <Card>
      <h2 className="text-display-sm">Status</h2>
      <StatusPill
        status={game.status}
        hiddenReason={game.hiddenReason}
        needsCheck={game.needsCheck}
      />
      {game.needsCheck ? (
        <p className="text-sm text-soft">
          Its page was broken before the Feed sync hid it, and the sync would show it again now. It
          stays off the site until you check it.
        </p>
      ) : game.status === 'broken' ? (
        <p className="text-sm text-soft">
          The health check decides when a broken Game comes back. Hiding it keeps it off the site
          whatever the check finds.
        </p>
      ) : null}
      {locked ? (
        <p className="rounded-md border-2 border-dashed border-soft p-3 text-sm font-bold">
          {reason ? hiddenBecause(reason) : 'The Feed sync hides it.'}
        </p>
      ) : null}
      {failure ? <ErrorLine>{failure}</ErrorLine> : null}
      <p role="status" className="text-sm font-bold empty:hidden">
        {saved && game.status === 'broken'
          ? 'Checking its page now. If it loads, Players see the Game within minutes.'
          : null}
      </p>
      <div className="flex flex-wrap gap-2">
        {game.needsCheck ? (
          <Button
            variant="ink"
            size="sm"
            disabled={busy}
            onClick={() => act(() => adminApi().showGame(game.slug))}
          >
            Check it and show it
          </Button>
        ) : null}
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

function WhereItShowsCard({ game, save }: { game: AdminGameDetail; save: SaveGame }) {
  const featuredHintId = useId();
  const sameScreenHintId = useId();
  const { busy, saved, failure, act } = useGameChange(save, {
    GAME_STATUS_LOCKED: 'Only active Games can be featured.',
    GAME_NOT_SWIPE_READY: `Can’t add ${game.title}: the swipe feed shows only Games that play on phones held upright.`,
  });
  const featurable = game.status === 'active';
  return (
    <Card>
      <h2 className="text-display-sm">Where it shows</h2>
      <div className="flex items-center justify-between gap-3 py-2.5">
        <div>
          <p className="font-extrabold">Featured</p>
          <p id={featuredHintId} className="text-sm font-semibold text-soft">
            {featurable ? 'In the home page’s featured row.' : 'Only active Games can be featured.'}
          </p>
        </div>
        <Switch
          aria-label="Featured"
          checked={game.featured}
          aria-describedby={featuredHintId}
          disabled={busy || (!game.featured && !featurable)}
          onClick={() =>
            act(() =>
              game.featured
                ? adminApi().unfeatureGame(game.slug)
                : adminApi().featureGame(game.slug),
            )
          }
        />
      </div>
      <div className="flex items-center justify-between gap-3 py-2.5">
        <div>
          <p className="font-extrabold">Same-screen 2-player</p>
          <p id={sameScreenHintId} className="text-sm font-semibold text-soft">
            Listed on /two-player and the home panel. Feed syncs keep your choice.
          </p>
        </div>
        <Switch
          aria-label="Same-screen 2-player"
          checked={game.sameScreenTwoPlayer}
          aria-describedby={sameScreenHintId}
          disabled={busy}
          onClick={() =>
            act(() =>
              game.sameScreenTwoPlayer
                ? adminApi().unmarkSameScreen(game.slug)
                : adminApi().markSameScreen(game.slug),
            )
          }
        />
      </div>
      <div className="grid gap-2 border-t border-skeleton py-2.5">
        <div>
          <p className="font-extrabold">Swipe feed</p>
          <p className="text-sm font-semibold text-soft">
            Try it on a phone first. Only tap-only Games held upright belong in the feed. Feed syncs
            keep your choice.
          </p>
        </div>
        <div>
          <SwipeFeedPill approved={game.swipeFeedApproved} suggested={game.swipeFeedSuggested} />
        </div>
        <SwipeFeedReasons checks={game.swipeFeedReasons} />
        {game.swipeFeedRank === null ? null : (
          <p className="text-sm font-semibold text-soft">Review rank {game.swipeFeedRank} of 5</p>
        )}
        <div className="flex flex-wrap gap-2">
          {game.swipeFeedApproved === true ? null : (
            <Button
              variant="ink"
              size="sm"
              disabled={busy}
              onClick={() => act(() => adminApi().approveSwipeFeed(game.slug))}
            >
              <Icon name="check" size={16} />
              Approve
            </Button>
          )}
          {game.swipeFeedApproved === false ? null : (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => act(() => adminApi().turnDownSwipeFeed(game.slug))}
            >
              Turn down
            </Button>
          )}
        </div>
      </div>
      {failure ? <ErrorLine>{failure}</ErrorLine> : null}
      <p role="status" className="text-sm font-bold">
        {saved ? 'Saved. Players see it within minutes.' : ''}
      </p>
    </Card>
  );
}
