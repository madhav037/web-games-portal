'use client';

import dynamic from 'next/dynamic';
import { Card } from '../ui/card';

const opening = () => (
  <Card className="col-span-full">
    <p role="status" className="text-soft">
      Loading…
    </p>
  </Card>
);

export const FriendsSlot = dynamic(
  () => import('./friends-screen').then((screen) => screen.FriendsScreen),
  { ssr: false, loading: opening },
);

export const FriendLinkSlot = dynamic(
  () => import('./friend-link-card').then((card) => card.FriendLinkCard),
  { ssr: false, loading: opening },
);
