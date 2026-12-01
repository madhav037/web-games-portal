import { ApiError } from '@wgp/api-contract';
import { notFound } from 'next/navigation';
import { GameFrame } from '../../../components/game/game-frame';
import { apiClient } from '../../../lib/api';

// shortcut: rendered on every request so the build needs no running API, spec 6 switches to ISR
export const dynamic = 'force-dynamic';

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const game = await apiClient()
    .getGame(slug)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') notFound();
      throw error;
    });
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-display-xl font-bold">{game.title}</h1>
      <GameFrame game={game} />
    </main>
  );
}
