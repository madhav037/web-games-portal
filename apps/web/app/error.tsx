'use client';

import { LazyServerError } from '../components/errors/lazy-server-error';
import { usePathname } from 'next/navigation';
import { isGamePath } from '../lib/game-path';

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <LazyServerError retry={retry} gameBar={isGamePath(usePathname())} />;
}
