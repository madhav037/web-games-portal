import { GameList } from '../components/catalog/game-list';
import { apiClient } from '../lib/api';

// shortcut: rendered on every request so the build needs no running API, spec 6 switches to ISR
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { data: games } = await apiClient().listGames();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">Web Games Portal</h1>
      <GameList games={games} />
    </main>
  );
}
