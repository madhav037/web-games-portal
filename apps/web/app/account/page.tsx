import type { Metadata } from 'next';
import { AccountPanel } from '../../components/account/account-panel';
import { friendRoomsOn } from '../../lib/env';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/account',
    title: `Account: ${siteName}`,
    description: `Your ${siteName} account.`,
    indexable: false,
  });
}

export default function AccountPage() {
  return (
    <main className="page-container max-w-160 py-4 md:py-6">
      <h1 className="mb-4 text-display-xl">Account</h1>
      <AccountPanel friendRooms={friendRoomsOn()} />
    </main>
  );
}
