import type { Metadata } from 'next';
import { LibraryView } from '../../components/library/library-view';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/library',
    title: `Library: ${siteName}`,
    description: `Your Favorites and the games you played lately on ${siteName}.`,
    indexable: false,
  });
}

export default function LibraryPage() {
  return (
    <main className="page-container py-4 md:py-6">
      <h1 className="mb-4 text-display-xl">Library</h1>
      <LibraryView />
    </main>
  );
}
