import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GameView, similarCount } from '../../../components/game/game-view';
import { InviteFriendsButton } from '../../../components/rooms/invite-friends-button';
import { RoomPanelSlot } from '../../../components/rooms/room-panel-slot';
import { voiceBarSlot } from '../../../components/rooms/voice-parts';
import { friendRoomsOn } from '../../../lib/env';
import { getGameOrNotFound, getRoomOrNotFound, listSimilarGamesOrNone } from '../../../lib/games';
import { gamePath } from '../../../lib/game-path';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';
import { shareImage } from '../../../lib/thumbnails';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ code: string }> };

async function loadRoomGame(code: string) {
  if (!friendRoomsOn()) notFound();
  const room = await getRoomOrNotFound(code);
  return { room, game: await getGameOrNotFound(room.gameSlug) };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { game } = await loadRoomGame((await params).code);
  return pageMetadata({
    path: gamePath(game.slug),
    title: `Play ${game.title} with friends`,
    description: `Play ${game.title} with your friends, free in your browser on ${siteName}.`,
    image: shareImage(game),
    indexable: false,
  });
}

export default async function RoomPage({ params }: Params) {
  const { room, game } = await loadRoomGame((await params).code);
  const similar = await listSimilarGamesOrNone(game.slug, similarCount);
  return (
    <GameView
      game={game}
      similar={similar}
      friendsAction={<InviteFriendsButton />}
      side={<RoomPanelSlot code={room.code} gameSlug={game.slug} />}
      underStage={<div id={voiceBarSlot} />}
    />
  );
}
