import type { Metadata } from 'next';
import { RecentGamesGrid } from '../../components/discovery/recent-games-grid';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/recent',
    title: `Recently played: ${siteName}`,
    description: `The games you played lately on ${siteName}, kept on this device.`,
    indexable: false,
  });
}

export default function RecentPage() {
  return (
    <main className="page-container py-4 md:py-6">
      <h1 className="mb-4 text-display-xl">Recently played</h1>
      <RecentGamesGrid />
    </main>
  );
}
