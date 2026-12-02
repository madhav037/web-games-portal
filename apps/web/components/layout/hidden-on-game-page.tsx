'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export function HiddenOnGamePage({ children }: { children: ReactNode }) {
  return usePathname().startsWith('/game/') ? null : children;
}
