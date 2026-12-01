import { GameList } from '../components/catalog/game-list';
import { apiClient } from '../lib/api';
import { siteName } from '../lib/site';

// shortcut: rendered on every request so the build needs no running API, spec 6 switches to ISR
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  // shortcut: shows only the first page (24 Games), spec 4 brings rows and more Games per page
  const { data: games } = await apiClient().listGames();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-display-xl font-bold">{siteName}</h1>
      <GameList games={games} />
    </main>
  );
}
