import type { Metadata } from 'next';
import { OfflineNotice } from '../../components/offline/offline-notice';
import { siteName } from '../../lib/site';

export const metadata: Metadata = {
  title: `You're offline: ${siteName}`,
  robots: { index: false },
};

export default function OfflinePage() {
  return (
    <main className="page-container py-6">
      <OfflineNotice />
    </main>
  );
}
