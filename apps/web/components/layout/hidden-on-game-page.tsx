'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isGamePath } from '../../lib/game-path';

export function HiddenOnGamePage({ children }: { children: ReactNode }) {
  return isGamePath(usePathname()) ? null : children;
}
