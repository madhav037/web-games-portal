'use client';

import type { BlockedPlayer } from '@wgp/api-contract/room-chat';
import { useEffect, useState } from 'react';
import { roomChatApi } from '../../lib/room-chat-api';
import { Button } from '../ui/button';
import { Card } from '../ui/card';

const playerName = (player: BlockedPlayer) => player.chatName ?? 'Player';

export function BlockedPlayers() {
  const [players, setPlayers] = useState<BlockedPlayer[] | 'loading' | 'failed'>('loading');
  const [unblocked, setUnblocked] = useState<string>();
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    roomChatApi(controller.signal)
      .listBlocks()
      .then(setPlayers, () => !controller.signal.aborted && setPlayers('failed'));
    return () => controller.abort();
  }, []);

  const unblock = async (player: BlockedPlayer) => {
    setFailure(undefined);
    try {
      await roomChatApi().unblockMember(player.memberId);
      setPlayers((shown) =>
        Array.isArray(shown) ? shown.filter((other) => other.memberId !== player.memberId) : shown,
      );
      setUnblocked(playerName(player));
    } catch {
      setFailure(`Couldn't unblock ${playerName(player)}, try again.`);
    }
  };

  return (
    <Card>
      <h2 className="text-display-sm">Blocked players</h2>
      {players === 'loading' ? (
        <div
          aria-busy="true"
          className="h-11 rounded-md bg-skeleton motion-safe:animate-skeleton"
        />
      ) : players === 'failed' ? (
        <p role="alert">Couldn&apos;t load your blocked players. Reload the page to try again.</p>
      ) : players.length === 0 ? (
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
    </Card>
  );
}
