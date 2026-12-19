import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { swipeFeedOn } from '../../lib/env';

export default function SwipeLayout({ children }: { children: ReactNode }) {
  if (!swipeFeedOn()) notFound();
  return children;
}
