import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FriendLinkSlot } from '../../../components/friends/friends-slots';
import { friendRoomsOn } from '../../../lib/env';
import { friendLinkPath } from '../../../lib/friend-path';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  if (!friendRoomsOn()) notFound();
  return pageMetadata({
    path: friendLinkPath((await params).code),
    title: `A friend link on ${siteName}`,
    description: `A friend sent you a link to be friends on ${siteName}, the free browser games site.`,
    indexable: false,
  });
}

export default async function FriendLinkPage({ params }: Params) {
  if (!friendRoomsOn()) notFound();
  return (
    <main className="page-container max-w-260 py-4 md:py-6">
      <FriendLinkSlot code={(await params).code} />
    </main>
  );
}
