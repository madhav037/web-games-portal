import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FriendsSlot } from '../../components/friends/friends-slots';
import { friendRoomsOn } from '../../lib/env';
import { friendsPath } from '../../lib/friend-path';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  if (!friendRoomsOn()) notFound();
  return pageMetadata({
    path: friendsPath,
    title: `Friends: ${siteName}`,
    description: `Your friends on ${siteName}.`,
    indexable: false,
  });
}

export default function FriendsPage() {
  if (!friendRoomsOn()) notFound();
  return (
    <main className="page-container grid max-w-180 grid-cols-[minmax(0,1fr)_auto] content-start items-center gap-x-3 gap-y-3.5 py-4 md:py-6">
      <h1 className="row-start-1 text-display-xl">Friends</h1>
      <FriendsSlot />
    </main>
  );
}
