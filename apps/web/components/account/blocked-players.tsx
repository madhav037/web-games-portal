'use client';

import type { BlockedPlayer } from '@wgp/api-contract/room-chat';
import { Ban, ChevronRight } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { roomChatApi } from '../../lib/room-chat-api';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Sheet } from '../ui/sheet';

const playerName = (player: BlockedPlayer) => player.chatName ?? 'Player';

export function BlockedPlayers() {
  const [players, setPlayers] = useState<BlockedPlayer[] | 'loading' | 'failed'>('loading');
  const [open, setOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const controller = new AbortController();
    roomChatApi(controller.signal)
      .listBlocks()
      .then(setPlayers, () => !controller.signal.aborted && setPlayers('failed'));
    return () => controller.abort();
  }, []);

  return (
    <Card className="py-2!">
      {players === 'failed' ? (
        <p role="alert" className="py-3">
          Couldn&apos;t load your blocked players. Reload the page to try again.
        </p>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={players === 'loading'}
          onClick={() => setOpen(true)}
          className="flex min-h-14 items-center gap-3 text-left font-display text-lg font-bold"
        >
          <Ban size={20} strokeWidth={2.5} aria-hidden="true" />
          <span className="mr-auto">Blocked players</span>
          {players === 'loading' ? (
            <span
              aria-busy="true"
              className="h-5 w-8 rounded-sm bg-skeleton motion-safe:animate-skeleton"
            />
          ) : (
            <span className="font-sans text-base text-soft">
              {players.length > 0 ? players.length : 'None'}
            </span>
          )}
          <ChevronRight size={18} strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}
      {open && Array.isArray(players) ? (
        <Sheet titleId={titleId} title="Blocked players" onClose={() => setOpen(false)}>
          <BlockedList
            players={players}
            onUnblocked={(player) =>
              setPlayers((shown) =>
                Array.isArray(shown)
                  ? shown.filter((other) => other.memberId !== player.memberId)
                  : shown,
              )
            }
          />
        </Sheet>
      ) : null}
    </Card>
  );
}

function BlockedList({
  players,
  onUnblocked,
}: {
  players: BlockedPlayer[];
  onUnblocked: (player: BlockedPlayer) => void;
}) {
  const [unblocked, setUnblocked] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const unblock = async (player: BlockedPlayer) => {
    setFailure(undefined);
    try {
      await roomChatApi().unblockMember(player.memberId);
      onUnblocked(player);
      setUnblocked(playerName(player));
    } catch {
      setFailure(`Couldn't unblock ${playerName(player)}, try again.`);
    }
  };

  return (
    <div className="mt-3 grid gap-3.5">
      {players.length === 0 ? (
        <p className="text-soft">
          You haven&apos;t blocked anyone. You can block someone from the member list in a friend
          room.
        </p>
      ) : (
        <>
          <p className="text-soft">
            You don&apos;t see their messages in any room, and they don&apos;t see yours. They
            aren&apos;t told.
          </p>
          <ul aria-label="Blocked players" className="grid gap-2">
            {players.map((player) => (
              <li
                key={player.memberId}
                className="flex min-h-11 flex-wrap items-center gap-2 font-display text-lg font-bold"
              >
                <span className="mr-auto">{playerName(player)}</span>
                <Button variant="outline" size="sm" onClick={() => void unblock(player)}>
                  Unblock<span className="sr-only"> {playerName(player)}</span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {failure ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : unblocked ? (
        <p role="status" className="text-sm font-bold">
          {unblocked} unblocked.
        </p>
      ) : null}
    </div>
  );
}
