import type { Metadata } from 'next';
import { RecentGamesGrid } from '../../components/discovery/recent-games-grid';
import { siteName } from '../../lib/site';

export const metadata: Metadata = {
  title: `Recently played: ${siteName}`,
  robots: { index: false },
};

export default function RecentPage() {
  return (
    <main className="page-container py-4 md:py-6">
      <h1 className="mb-4 text-display-xl">Recently played</h1>
      <RecentGamesGrid />
    </main>
  );
}
