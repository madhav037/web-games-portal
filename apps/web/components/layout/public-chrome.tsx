'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isAdminPath } from '../../lib/admin-path';
import { isGamePath } from '../../lib/game-path';

export function PublicChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  return isGamePath(path) || isAdminPath(path) ? null : children;
}
